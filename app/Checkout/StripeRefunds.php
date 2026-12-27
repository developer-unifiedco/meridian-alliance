<?php

namespace App\Checkout;

use App\Constants\PaymentGateway;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Models\Order;
use App\Models\Transaction;
use App\Notifications\AdminNotifications;
use App\Notifications\CustomerOrderUpdate;
use App\Notifications\OrderAttention;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Stripe\Refund;
use Throwable;

final class StripeRefunds
{
    public function __construct(private StripeGateway $gateway) {}

    public function reconcile(Transaction $refund, string $id): void
    {
        $this->assertMode($refund);
        $remote = $this->gateway->refund($id);
        if ($remote->id !== $id) {
            throw new RuntimeException('Stripe returned a different refund ID.');
        }
        $this->apply($refund, $remote);
    }

    public function maintain(): void
    {
        $started = hrtime(true);
        Transaction::query()->where('gateway', PaymentGateway::STRIPE)
            ->where('status', TransactionStatus::REFUND_PENDING)
            ->where('updated_at', '<=', now()->subMinute())
            ->orderBy('updated_at')->orderBy('id')->limit(100)->get()->each(function (Transaction $refund) use ($started) {
                if (hrtime(true) - $started > 15_000_000_000) {
                    return false;
                }
                try {
                    $this->submit($refund);
                } catch (Throwable $error) {
                    report($error);
                } finally {
                    $refund->touch();
                }
            });
    }

    public function submit(Transaction $refund): void
    {
        $this->assertMode($refund);
        $refund = DB::transaction(function () use ($refund): Transaction {
            $current = Transaction::query()->lockForUpdate()->findOrFail($refund->id);
            if ($current->status === TransactionStatus::REFUND_PENDING && ! isset($current->payload['submitted_at'])) {
                $current->update(['payload' => [...$current->payload, 'submitted_at' => now()->timestamp]]);
            }

            return $current;
        }, attempts: 3);

        if ($refund->status !== TransactionStatus::REFUND_PENDING) {
            return;
        }

        if ($refund->provider_invoice_id !== null) {
            $this->reconcile($refund, $refund->provider_invoice_id);

            return;
        }

        // Stripe can discard idempotency keys after 24 hours. Look up an ambiguous refund before allowing staff review.
        if ($refund->payload['submitted_at'] <= now()->subHours(23)->timestamp) {
            $remote = $this->gateway->findRefund($refund);
            if ($remote === null) {
                $this->markForReview($refund);

                return;
            }
        } else {
            $remote = $this->gateway->createRefund($refund);
        }

        $this->apply($refund, $remote);
    }

    private function apply(Transaction $refund, Refund $remote): void
    {
        $this->transition($refund, function (Order $order, Transaction $current) use ($remote): void {
            if (($remote->metadata->meridian_refund ?? null) !== $current->reference
                || $remote->payment_intent !== ($current->payload['payment_reference'] ?? null)
                || $remote->currency !== strtolower($order->currency_code)
                || $remote->amount !== StripeGateway::minor($current->amount)
                || ($current->provider_invoice_id !== null && $current->provider_invoice_id !== $remote->id)) {
                throw new RuntimeException('Stripe refund does not match the order, payment, or refund amount.');
            }

            $live = $current->payload['live'];
            $complete = $live ? TransactionStatus::REFUNDED : TransactionStatus::TEST_REFUNDED;
            $status = match ($remote->status) {
                'succeeded' => $complete,
                'failed', 'canceled', 'requires_action' => TransactionStatus::REFUND_FAILED,
                default => TransactionStatus::REFUND_PENDING,
            };

            // A refund can fail after Stripe first reports success. A stale pending response cannot undo completion.
            if ($status === TransactionStatus::REFUND_PENDING && $current->status !== $status) {
                return;
            }
            if ($status === $complete && $current->status === TransactionStatus::REFUND_FAILED
                && in_array($current->payload['stripe_status'] ?? null, ['failed', 'canceled'], true)) {
                return;
            }

            $changed = $current->status !== $status;
            $current->update([
                'provider_invoice_id' => $remote->id,
                'status' => $status,
                'payload' => [...$current->payload, 'external_reference' => $remote->id, 'stripe_status' => $remote->status],
            ]);
            if (! $changed) {
                return;
            }

            $captured = $order->transactions()->where('gateway', PaymentGateway::STRIPE)
                ->whereIn('status', [TransactionStatus::PAID, TransactionStatus::TEST_PAID])->sole();
            $totalRefunded = $order->transactions()->where('gateway', PaymentGateway::STRIPE)->where('status', $complete)->sum('amount');
            $refundedMinor = StripeGateway::minor((string) $totalRefunded);
            $order->update(['payment_status' => match (true) {
                $refundedMinor >= StripeGateway::minor($captured->amount) => $live ? PaymentStatus::REFUNDED : PaymentStatus::TEST_REFUNDED,
                $refundedMinor > 0 => $live ? PaymentStatus::PARTIALLY_REFUNDED : PaymentStatus::TEST_PARTIALLY_REFUNDED,
                default => $live ? PaymentStatus::PAID : PaymentStatus::TEST_PAID,
            }]);
            if ($status === TransactionStatus::REFUND_FAILED) {
                $this->notifyFailure($order, $current);
            } elseif ($status === $complete) {
                $return = $order->returns()->where('refund_transaction_id', $current->id)->first();
                (new CustomerOrderUpdate($order, 'Refund completed', 'Stripe confirmed your refund.', $return, $current))
                    ->dispatch($order->user);
            }
        });
    }

    private function markForReview(Transaction $refund): void
    {
        $this->transition($refund, function (Order $order, Transaction $current): void {
            if ($current->status === TransactionStatus::REFUND_PENDING && $current->provider_invoice_id === null) {
                $current->update(['status' => TransactionStatus::REFUND_FAILED]);
                $this->notifyFailure($order, $current);
            }
        });
    }

    private function notifyFailure(Order $order, Transaction $refund): void
    {
        $return = $order->returns()->where('refund_transaction_id', $refund->id)->first();
        AdminNotifications::dispatch(new OrderAttention($order->order_number, 'Stripe refund needs attention', isReturn: $return !== null));
        (new CustomerOrderUpdate($order, 'Refund needs attention', 'We need to review your refund. You can follow its status in My Orders.', $return, $refund))
            ->dispatch($order->user);
    }

    private function transition(Transaction $refund, callable $callback): void
    {
        DB::transaction(function () use ($refund, $callback): void {
            $order = Order::query()->lockForUpdate()->findOrFail($refund->order_id);
            $callback($order, $order->transactions()->findOrFail($refund->id));
        }, attempts: 3);
    }

    private function assertMode(Transaction $refund): void
    {
        if (($refund->payload['live'] ?? null) !== $this->gateway->live()) {
            throw new RuntimeException('Stripe credentials do not match the refund mode.');
        }
    }
}
