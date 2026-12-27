<?php

namespace App\Checkout;

use App\Constants\OrderStatus;
use App\Constants\PaymentGateway;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Models\CheckoutReservation;
use App\Models\Order;
use App\Models\Transaction;
use App\Notifications\CustomerOrderUpdate;
use App\Orders\OrderResolution;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Stripe\Checkout\Session;
use Stripe\Exception\InvalidRequestException;
use Stripe\PaymentIntent;
use Throwable;

final class StripeCheckout
{
    public const int SESSION_MINUTES = 35;

    private const int CREATE_MINUTES = 4;

    public function __construct(private StripeGateway $gateway, private CheckoutOrders $orders, private OrderResolution $resolution) {}

    public function prepare(Order $order, CheckoutReservation $reservation): void
    {
        $payment = $order->transactions()->where('gateway', PaymentGateway::STRIPE)->sole();
        $expires = $reservation->payment_due_at->getTimestamp();
        $payment->update(['amount' => StripeGateway::decimal(StripeGateway::minor($payment->amount)), 'payload' => [
            'live' => $this->gateway->live(),
            'expires_at' => $expires,
            'checkout_parameters' => $this->gateway->checkoutParameters($order, $payment, $expires),
        ]]);
    }

    public function canOpen(Transaction $payment): bool
    {
        return $payment->status === TransactionStatus::PENDING
            && ($payment->provider_invoice_id === null
                ? $payment->created_at->copy()->addMinutes(self::CREATE_MINUTES)->isFuture()
                : ($payment->payload['session_status'] ?? null) === 'open'
                    && ($payment->payload['expires_at'] ?? 0) > now()->timestamp);
    }

    public function open(Order $order): ?string
    {
        $payment = $order->transactions()->where('gateway', PaymentGateway::STRIPE)->sole();
        if ($order->status !== OrderStatus::AWAITING_PAYMENT || ! $this->canOpen($payment)) {
            return null;
        }

        try {
            $this->assertMode($payment);
            $session = $payment->provider_invoice_id === null
                ? $this->gateway->createSession($payment)
                : $this->gateway->session($payment->provider_invoice_id);
            $this->apply($payment, $session);

            if ($order->fresh()->status !== OrderStatus::AWAITING_PAYMENT || ! $this->canOpen($payment->refresh())) {
                return null;
            }
            if (! is_string($session->url) || ! $this->validUrl($session->url)) {
                throw new RuntimeException('Stripe returned an invalid Checkout URL.');
            }

            return $session->url;
        } catch (Throwable $error) {
            report($error);
            throw ValidationException::withMessages(['payment' => 'Stripe Checkout could not be opened. Try opening the same payment again.']);
        }
    }

    public function reconcile(Transaction $payment, string $id, bool $asyncFailed = false): void
    {
        $this->assertMode($payment);
        $session = $this->gateway->session($id);
        if ($session->id !== $id) {
            throw new RuntimeException('Stripe returned a different Checkout Session ID.');
        }
        $this->apply($payment, $session, $asyncFailed);
    }

    public function maintain(): void
    {
        CheckoutReservation::query()->where('status', CheckoutReservation::PENDING)->where('payment_due_at', '<=', now())
            ->whereExists(fn ($query) => $query->from('orders')->join('transactions', 'transactions.order_id', '=', 'orders.id')
                ->whereColumn('orders.checkout_token', 'checkout_reservations.token')
                ->whereColumn('orders.user_id', 'checkout_reservations.user_id')
                ->where('transactions.gateway', PaymentGateway::STRIPE)->where('transactions.status', TransactionStatus::PENDING))
            ->update(['status' => CheckoutReservation::EXPIRED]);

        $started = hrtime(true);
        Transaction::query()->where('gateway', PaymentGateway::STRIPE)
            ->where('status', TransactionStatus::PENDING)
            ->where('updated_at', '<=', now()->subMinute())
            ->orderBy('updated_at')->orderBy('id')->limit(100)->get()
            ->each(function (Transaction $payment) use ($started) {
                if (hrtime(true) - $started > 15_000_000_000) {
                    return false;
                }
                try {
                    $order = $payment->order;
                    $hold = $this->reservation($order);
                    $due = $hold->payment_due_at->isPast();

                    if ($payment->provider_invoice_id === null) {
                        if (! $this->canOpen($payment)) {
                            $this->transition($payment, function (Order $order, CheckoutReservation $hold, Transaction $current): void {
                                if ($current->provider_invoice_id === null && $current->status === TransactionStatus::PENDING) {
                                    $this->fail($order, $hold, $current, 'session_unavailable');
                                }
                            });
                        }

                        return;
                    }

                    $this->assertMode($payment);
                    $session = $this->gateway->session($payment->provider_invoice_id);
                    if ($session->status === 'open' && ($due || $order->status === OrderStatus::CANCELLED)) {
                        try {
                            $session = $this->gateway->expire($session->id);
                        } catch (InvalidRequestException) {
                            // A payment can complete between retrieval and expiration.
                            $session = $this->gateway->session($session->id);
                        }
                    }
                    $this->apply($payment, $session);
                } catch (Throwable $error) {
                    report($error);
                } finally {
                    $payment->touch();
                }
            });
    }

    private function apply(Transaction $payment, Session $session, bool $asyncFailed = false): void
    {
        $this->transition($payment, function (Order $order, CheckoutReservation $hold, Transaction $current) use ($session, $asyncFailed): void {
            if ($session->mode !== 'payment'
                || $session->client_reference_id !== $current->reference
                || ($session->metadata->meridian_payment ?? null) !== $current->reference
                || $session->livemode !== ($current->payload['live'] ?? null)
                || $session->currency !== strtolower($order->currency_code)
                || $session->amount_total !== StripeGateway::minor($current->amount)
                || ($current->provider_invoice_id !== null && $current->provider_invoice_id !== $session->id)) {
                throw new RuntimeException('Stripe Checkout Session does not match its payment.');
            }

            if (in_array($current->status, [TransactionStatus::PAID, TransactionStatus::TEST_PAID], true)) {
                return;
            }

            $intent = $session->payment_intent;
            if ($session->status === 'complete' && $session->payment_status === 'paid') {
                if (! $intent instanceof PaymentIntent || $intent->status !== 'succeeded'
                    || $intent->livemode !== $session->livemode || $intent->currency !== $session->currency
                    || $intent->amount_received !== $session->amount_total) {
                    throw new RuntimeException('Stripe Checkout payment intent does not match the captured order amount.');
                }

                $current->update([
                    'provider_invoice_id' => $session->id,
                    'status' => $session->livemode ? TransactionStatus::PAID : TransactionStatus::TEST_PAID,
                    'payload' => ['live' => $session->livemode, 'payment_id' => $intent->id],
                ]);
                $order->update(['payment_reference' => $intent->id, 'payment_status' => $session->livemode ? PaymentStatus::PAID : PaymentStatus::TEST_PAID]);
                if ($order->status === OrderStatus::AWAITING_PAYMENT && $this->orders->allocate($hold, $order)) {
                    $this->orders->confirm($order, $order->payment_status);

                    return;
                }

                $hold->update(['status' => CheckoutReservation::FAILED]);
                if ($order->cancellation_reason === null) {
                    $order->update([
                        'status' => OrderStatus::CANCELLED, 'cancelled_at' => now(),
                        'cancellation_reason' => 'Stock became unavailable before payment cleared.',
                    ]);
                }
                $refund = $this->resolution->createRefund($order, $current->amount, ! $session->livemode);
                (new CustomerOrderUpdate($order, 'Refund pending', 'Your order was cancelled and your full refund is pending.', refund: $refund))
                    ->dispatch($order->user);

                return;
            }

            if ($current->status !== TransactionStatus::PENDING) {
                return;
            }

            if ($session->status === 'open' && ($current->payload['session_status'] ?? null) === 'complete') {
                return;
            }

            $current->update([
                'provider_invoice_id' => $session->id,
                'payload' => [
                    'live' => $session->livemode,
                    'expires_at' => $current->payload['expires_at'],
                    'session_status' => $session->status,
                ],
            ]);
            if ($session->status === 'expired') {
                $this->fail($order, $hold, $current, 'session_expired');
            } elseif ($session->status === 'complete' && $intent instanceof PaymentIntent
                && ($intent->status === 'canceled' || ($intent->status === 'requires_payment_method' && ($asyncFailed || $intent->last_payment_error !== null)))) {
                $this->fail($order, $hold, $current, 'payment_failed');
            }
        });
    }

    private function fail(Order $order, CheckoutReservation $hold, Transaction $payment, string $reason): void
    {
        $hold->update(['status' => CheckoutReservation::FAILED]);
        $payment->update(['status' => TransactionStatus::FAILED, 'payload' => ['live' => $payment->payload['live'], 'reason' => $reason]]);
        $order->update(['status' => OrderStatus::CANCELLED, 'payment_status' => PaymentStatus::FAILED]);
        if ($order->cancellation_reason === null) {
            (new CustomerOrderUpdate($order, 'Payment could not be completed', 'Start a new checkout to try again.'))->dispatch($order->user);
        }
    }

    private function transition(Transaction $payment, callable $callback): void
    {
        DB::transaction(function () use ($payment, $callback): void {
            $order = Order::query()->lockForUpdate()->findOrFail($payment->order_id);
            $hold = $this->reservation($order, lock: true);
            $callback($order, $hold, $order->transactions()->findOrFail($payment->id));
        }, attempts: 3);
    }

    private function reservation(Order $order, bool $lock = false): CheckoutReservation
    {
        return CheckoutReservation::query()->where('token', $order->checkout_token)->where('user_id', $order->user_id)
            ->when($lock, fn ($query) => $query->lockForUpdate())->firstOrFail();
    }

    private function assertMode(Transaction $payment): void
    {
        if (($payment->payload['live'] ?? null) !== $this->gateway->live()) {
            throw new RuntimeException('Stripe credentials do not match the payment mode.');
        }
    }

    private function validUrl(string $url): bool
    {
        $parts = parse_url($url);

        return ($parts['scheme'] ?? null) === 'https' && ($parts['host'] ?? null) === 'checkout.stripe.com'
            && ! isset($parts['user']) && ! isset($parts['pass']) && ! isset($parts['port']);
    }
}
