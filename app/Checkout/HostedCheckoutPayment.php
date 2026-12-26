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
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

final class HostedCheckoutPayment
{
    public const int INVOICE_MINUTES = 20;

    public function __construct(private MyFatoorahGateway $gateway, private CheckoutOrders $orders) {}

    public function open(Order $order): string
    {
        $transaction = $order->transactions()->where('gateway', PaymentGateway::MYFATOORAH)->firstOrFail();
        if ($transaction->provider_invoice_id && $transaction->status === TransactionStatus::PENDING) {
            return $transaction->payload['url'];
        }

        // The link is only returned to the browser after its invoice ID has been persisted.
        try {
            $reservation = $this->reservation($order)->firstOrFail();
            $invoice = $this->gateway->createInvoice(
                $order, $order->shipping_address['country_code'], $reservation->payment_due_at->copy()->utc(),
            );
            $transaction->update(['provider_invoice_id' => $invoice['id'], 'payload' => ['url' => $invoice['url'], 'sandbox' => (bool) config('services.myfatoorah.sandbox')]]);

            return $invoice['url'];
        } catch (Throwable $exception) {
            report($exception);
            $this->failUnopened($order);
            throw ValidationException::withMessages(['payment' => 'Online payment could not be opened. Start a new checkout to try again.']);
        }
    }

    public function refresh(Transaction $attempt): void
    {
        $order = $attempt->order;
        $invoice = $this->gateway->status($order->shipping_address['country_code'], $attempt->provider_invoice_id);
        if ((string) ($invoice['InvoiceId'] ?? '') !== $attempt->provider_invoice_id
            || ($invoice['CustomerReference'] ?? null) !== $attempt->reference) {
            throw new RuntimeException('Hosted payment returned a different invoice or reference.');
        }
        $status = strtolower((string) ($invoice['InvoiceStatus'] ?? ''));
        $transactions = collect($invoice['InvoiceTransactions'] ?? []);
        $successful = $transactions->first(fn ($item) => in_array(strtolower((string) ($item['TransactionStatus'] ?? '')), ['success', 'succss'], true));
        $unresolved = $transactions->contains(fn ($item) => ! in_array(
            strtolower((string) ($item['TransactionStatus'] ?? '')),
            ['success', 'succss', 'failed', 'canceled', 'cancelled'],
            true,
        ));

        DB::transaction(function () use ($attempt, $order, $status, $successful, $unresolved): void {
            $reservation = $this->reservation($order)->lockForUpdate()->firstOrFail();
            $current = Order::query()->lockForUpdate()->findOrFail($order->id);
            $transaction = $current->transactions()->whereKey($attempt->id)->firstOrFail();
            if ($transaction->status !== TransactionStatus::PENDING) {
                return;
            }

            if ($status === 'paid') {
                $currency = $successful['PaidCurrency'] ?? null;
                $amount = $successful['PaidCurrencyValue'] ?? null;
                $paymentId = $successful['PaymentId'] ?? null;
                if ($currency !== $current->currency_code || ! is_numeric($amount)
                    || (int) round((float) $amount * 1000) !== (int) round((float) $current->total_amount * 1000)
                    || blank($paymentId)) {
                    throw new RuntimeException('Hosted payment must be reviewed because the amount, currency or transaction ID did not match.');
                }

                $test = (bool) ($transaction->payload['sandbox'] ?? false);
                $current->update(['payment_reference' => (string) $paymentId]);
                $transaction->update([
                    'status' => $test ? TransactionStatus::TEST_PAID : TransactionStatus::PAID,
                    'payload' => ['payment_id' => (string) $paymentId, 'sandbox' => $test],
                ]);
                if ($this->orders->allocate($reservation, $current)) {
                    $this->orders->confirm($current, $test ? PaymentStatus::TEST_PAID : PaymentStatus::PAID);

                    return;
                }

                $reservation->update(['status' => CheckoutReservation::FAILED]);
                $current->update([
                    'status' => OrderStatus::CANCELLED,
                    'payment_status' => $test ? PaymentStatus::TEST_REFUNDED : PaymentStatus::PAID,
                    'cancellation_reason' => 'Stock expired or became unavailable before payment cleared.',
                    'cancelled_at' => now(),
                ]);
                $refund = $current->transactions()->create([
                    'user_id' => $current->user_id, 'reference' => OrderResolution::refundReference($current),
                    'gateway' => PaymentGateway::MYFATOORAH,
                    'status' => $test ? TransactionStatus::TEST_REFUNDED : TransactionStatus::REFUND_PENDING,
                    'amount' => $current->total_amount,
                    'payload' => ['payment_reference' => (string) $paymentId, 'reason' => 'stock_unavailable'],
                ]);
                $update = new CustomerOrderUpdate(
                    $current, 'Order cancelled',
                    $test ? 'Stock became unavailable. Your test refund was recorded.'
                        : 'Stock became unavailable after payment. Your refund is pending.',
                    refund: $refund,
                );
                DB::afterCommit(function () use ($current, $update): void {
                    try {
                        $current->user->notifyNow($update);
                    } catch (Throwable $exception) {
                        report($exception);
                    }
                });
                $update->queueMail($current->user);

                return;
            }

            if ($unresolved || $successful) {
                return;
            }
            if (in_array($status, ['expired', 'canceled', 'cancelled'], true)) {
                $this->fail($reservation, $current, $transaction, $status === 'expired' ? 'invoice_expired' : 'invoice_cancelled');

                return;
            }
            // MyFatoorah can keep an expired invoice pending. Release its stock after the link
            // expires, while continuing to reconcile any late payment against available stock.
            if ($status === 'pending' && $reservation->status === CheckoutReservation::PENDING
                && $reservation->payment_due_at?->copy()->addMinutes(5)->isPast()) {
                $reservation->update(['status' => CheckoutReservation::EXPIRED]);
            }
        }, attempts: 3);
    }

    public function maintain(): void
    {
        $pending = Transaction::query()->where('gateway', PaymentGateway::MYFATOORAH)
            ->where('status', TransactionStatus::PENDING);
        (clone $pending)->whereNull('provider_invoice_id')->where('created_at', '<=', now()->subMinutes(5))
            ->limit(30)->get()->each(fn (Transaction $attempt) => $this->failUnopened($attempt->order));
        $pending->whereNotNull('provider_invoice_id')->where('updated_at', '<=', now()->subMinute())
            ->oldest('updated_at')->limit(30)->get()->each(function (Transaction $attempt): void {
                try {
                    $this->refresh($attempt);
                } catch (Throwable $exception) {
                    report($exception);
                } finally {
                    $attempt->touch();
                }
            });
    }

    private function failUnopened(Order $order): void
    {
        DB::transaction(function () use ($order): void {
            $reservation = $this->reservation($order)->lockForUpdate()->firstOrFail();
            $current = Order::query()->lockForUpdate()->findOrFail($order->id);
            $transaction = $current->transactions()->where('gateway', PaymentGateway::MYFATOORAH)
                ->where('status', TransactionStatus::PENDING)->whereNull('provider_invoice_id')->first();
            if ($transaction) {
                $this->fail($reservation, $current, $transaction, 'invoice_unavailable');
            }
        }, attempts: 3);
    }

    private function reservation(Order $order): Builder
    {
        return CheckoutReservation::query()->where('token', $order->checkout_token)->where('user_id', $order->user_id);
    }

    private function fail(CheckoutReservation $reservation, Order $order, Transaction $transaction, string $reason): void
    {
        $reservation->update(['status' => CheckoutReservation::FAILED]);
        $order->update(['status' => OrderStatus::CANCELLED, 'payment_status' => PaymentStatus::FAILED]);
        $transaction->update(['status' => TransactionStatus::FAILED, 'payload' => ['reason' => $reason]]);
        [$title, $body] = match ($reason) {
            'invoice_expired' => ['Payment expired', 'The payment window closed. Start a new checkout to try again.'],
            'invoice_cancelled' => ['Payment cancelled', 'The online payment was cancelled. Start a new checkout to try again.'],
            default => ['Payment unavailable', 'The online payment could not be opened. Start a new checkout to try again.'],
        };
        (new CustomerOrderUpdate($order, $title, $body))->queueMail($order->user);
    }
}
