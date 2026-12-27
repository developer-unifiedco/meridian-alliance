<?php

namespace App\Orders;

use App\Checkout\CheckoutReservations;
use App\Checkout\StripeGateway;
use App\Constants\OrderStatus;
use App\Constants\PaymentGateway;
use App\Constants\PaymentMethod;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Inventory\StockLevels;
use App\Models\Admin;
use App\Models\CheckoutReservation;
use App\Models\Order;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Warehouse;
use App\Notifications\AdminNotifications;
use App\Notifications\CustomerOrderUpdate;
use App\Notifications\OrderAttention;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class OrderResolution
{
    public function __construct(private CheckoutReservations $reservations, private StockLevels $stock) {}

    public static function allowed(Order $order): bool
    {
        if ($order->status === OrderStatus::AWAITING_PAYMENT && $order->payment_status === PaymentStatus::PENDING) {
            return $order->shipped_at === null && $order->delivered_at === null
                && $order->transactions->contains(fn (Transaction $payment) => $payment->gateway === PaymentGateway::STRIPE && $payment->status === TransactionStatus::PENDING);
        }

        return $order->shipped_at === null && $order->delivered_at === null
            && (OrderStatus::needsReview($order->status) || OrderStatus::awaitsShipment($order->status))
            && ! in_array($order->payment_status, [PaymentStatus::PENDING, PaymentStatus::REFUNDED, PaymentStatus::TEST_REFUNDED,
                PaymentStatus::PARTIALLY_REFUNDED, PaymentStatus::TEST_PARTIALLY_REFUNDED], true);
    }

    public static function canFailDelivery(Order $order): bool
    {
        return $order->status === OrderStatus::SHIPPED && $order->delivered_at === null
            && ! in_array($order->payment_status, [PaymentStatus::PENDING, PaymentStatus::REFUNDED, PaymentStatus::TEST_REFUNDED,
                PaymentStatus::PARTIALLY_REFUNDED, PaymentStatus::TEST_PARTIALLY_REFUNDED], true);
    }

    /** @return array{amount: string, deliveryChargeExcluded: string, partial: bool}|null */
    public static function failedDeliveryRefund(Order $order): ?array
    {
        if (! in_array($order->payment_status, [PaymentStatus::PAID, PaymentStatus::TEST_PAID], true)) {
            return null;
        }

        $paid = (int) round((float) self::refundAmount($order) * 1000);
        $shipping = min($paid, max(0, (int) round((float) $order->shipping_amount * 1000)));
        $subtotal = max(0, (int) round(((float) $order->subtotal - (float) $order->discount_amount) * 1000));
        $amount = min($subtotal, $paid - $shipping);

        if (self::stripePayment($order)) {
            $amount = intdiv($amount, 10) * 10;
        }

        return [
            'amount' => number_format($amount / 1000, 3, '.', ''),
            'deliveryChargeExcluded' => number_format($shipping / 1000, 3, '.', ''),
            'partial' => $amount < $paid,
        ];
    }

    public static function refundAmount(Order $order): string
    {
        if ($stripe = self::stripePayment($order)) {
            return $stripe->amount;
        }

        $payments = self::payments($order);
        if ($payments->isEmpty()) {
            return $order->total_amount;
        }

        $captured = $payments->sum(fn (Transaction $payment) => (int) round((float) $payment->amount * 1000));
        $total = (int) round((float) $order->total_amount * 1000);

        return number_format(min($captured, $total) / 1000, 3, '.', '');
    }

    /** @return Collection<int, Transaction> */
    private static function payments(Order $order): Collection
    {
        return $order->transactions->where('status',
            $order->payment_status === PaymentStatus::TEST_PAID ? TransactionStatus::TEST_PAID : TransactionStatus::PAID);
    }

    public static function stripePayment(Order $order): ?Transaction
    {
        return $order->transactions->first(fn (Transaction $payment) => $payment->gateway === PaymentGateway::STRIPE
            && in_array($payment->status, [TransactionStatus::PAID, TransactionStatus::TEST_PAID], true));
    }

    public static function refundReference(Order $order): string
    {
        return 'REFUND-'.$order->order_number;
    }

    /** @return array{status: string, amount: string, reference: string, pending: bool, automatic: bool, deliveryChargeExcluded: string|null}|null */
    public static function refundDetails(?Transaction $refund): ?array
    {
        if ($refund === null) {
            return null;
        }

        return [
            'status' => TransactionStatus::label($refund->status),
            'amount' => $refund->amount,
            'reference' => $refund->payload['external_reference'] ?? $refund->reference,
            'pending' => $refund->status === TransactionStatus::REFUND_PENDING,
            'automatic' => $refund->gateway === PaymentGateway::STRIPE,
            'deliveryChargeExcluded' => $refund->payload['delivery_charge_excluded'] ?? null,
        ];
    }

    public function cancel(Order $order, Admin|User $actor, string $reason): void
    {
        DB::transaction(function () use ($order, $actor, $reason): void {
            $current = Order::query()->lockForUpdate()->findOrFail($order->id);
            $customer = $actor instanceof User;
            abort_if($customer && $current->user_id !== $actor->id, 404);

            if ($current->cancellation_reason !== null) {
                return;
            }
            if (! self::allowed($current)) {
                throw ValidationException::withMessages(['action' => 'Only orders awaiting fulfillment with a resolved payment status can be cancelled.']);
            }

            $test = $current->payment_status === PaymentStatus::TEST_PAID;
            $amount = $test || $current->payment_status === PaymentStatus::PAID ? self::refundAmount($current) : '0.000';
            $refundNeeded = (float) $amount > 0;
            $stripe = self::stripePayment($current) !== null;
            $pending = $current->payment_status === PaymentStatus::PENDING;
            if ($pending) {
                CheckoutReservation::query()->where('token', $current->checkout_token)->where('user_id', $current->user_id)
                    ->where('status', CheckoutReservation::PENDING)->update(['status' => CheckoutReservation::RELEASED]);
            }

            $this->restoreStock($current);
            $this->voidUncollectedCash($current);

            $current->update([
                'status' => OrderStatus::CANCELLED,
                'cancellation_reason' => $reason,
                'cancelled_at' => now(),
                'cancelled_by_admin_id' => $customer ? null : $actor->id,
                'cancelled_by_customer' => $customer,
                'payment_status' => $refundNeeded && $test && ! $stripe ? PaymentStatus::TEST_REFUNDED : $current->payment_status,
            ]);

            $refund = $refundNeeded ? $this->createRefund($current, $amount, $test) : null;

            $message = match (true) {
                $refundNeeded && $test && ! $stripe => 'Your test refund is complete.',
                $pending => 'If your payment clears, we will refund the full amount.',
                $refundNeeded => 'Your refund is pending.',
                default => 'View your order for the cancellation reason.',
            };
            (new CustomerOrderUpdate($current, 'Order cancelled', $message, refund: $refund))->dispatch($current->user);
            if ($customer) {
                AdminNotifications::dispatch(new OrderAttention($current->order_number, 'Customer cancelled an order'));
            }
        }, attempts: 3);
    }

    public function failDelivery(Order $order, Admin $admin, string $reason): void
    {
        DB::transaction(function () use ($order, $admin, $reason): void {
            $current = Order::query()->lockForUpdate()->findOrFail($order->id);
            if ($current->status === OrderStatus::DELIVERY_FAILED) {
                return;
            }
            if (! self::canFailDelivery($current)) {
                throw ValidationException::withMessages(['action' => 'Only dispatched orders with a resolved payment can be marked as unsuccessful.']);
            }

            $this->voidUncollectedCash($current);
            $refund = self::failedDeliveryRefund($current);
            $refundNeeded = $refund !== null && (float) $refund['amount'] > 0;
            $stripe = self::stripePayment($current) !== null;
            $test = $current->payment_status === PaymentStatus::TEST_PAID;
            $refundTransaction = $refundNeeded ? $this->createRefund($current, $refund['amount'], $test, [
                'delivery_charge_excluded' => $refund['deliveryChargeExcluded'],
                'partial' => $refund['partial'],
            ]) : null;

            $current->update([
                'status' => OrderStatus::DELIVERY_FAILED,
                'delivery_failure_reason' => $reason,
                'delivery_failed_at' => now(),
                'delivery_failed_by_admin_id' => $admin->id,
                'payment_status' => $refundNeeded && $test && ! $stripe
                    ? ($refund['partial'] ? PaymentStatus::TEST_PARTIALLY_REFUNDED : PaymentStatus::TEST_REFUNDED)
                    : $current->payment_status,
            ]);

            $message = match (true) {
                $refundNeeded && $test && ! $stripe => 'Your test refund is complete. View the breakdown in My Orders.',
                $refundNeeded => 'Your refund is pending. View the breakdown in My Orders.',
                default => 'View My Orders for your delivery details.',
            };
            (new CustomerOrderUpdate($current, 'Delivery unsuccessful', $message, refund: $refundTransaction))
                ->dispatch($current->user, push: true);
        }, attempts: 3);
    }

    /** @param array<string, mixed> $details */
    public function createRefund(Order $order, string $amount, bool $test, array $details = [], ?string $reference = null): Transaction
    {
        $paymentStatus = $test ? TransactionStatus::TEST_PAID : TransactionStatus::PAID;
        $payment = self::stripePayment($order) ?? $order->transactions->first(fn (Transaction $transaction) => $transaction->status === $paymentStatus);

        $stripe = $payment?->gateway === PaymentGateway::STRIPE;
        if ($stripe) {
            $amount = StripeGateway::decimal(StripeGateway::minor($amount));
            $details['live'] = $payment->payload['live'];
        }

        return $order->transactions()->create([
            'user_id' => $order->user_id,
            'reference' => $reference ?? self::refundReference($order),
            'gateway' => $payment->gateway ?? ($test ? PaymentGateway::DEMO : PaymentGateway::MANUAL),
            'status' => $test && ! $stripe ? TransactionStatus::TEST_REFUNDED : TransactionStatus::REFUND_PENDING,
            'amount' => $amount,
            'payload' => ['payment_reference' => $payment->payload['payment_id'] ?? $payment->reference ?? $order->payment_reference, ...$details],
        ]);
    }

    public function recordRefund(Order $order, Admin $admin, string $reference): void
    {
        DB::transaction(function () use ($order, $admin, $reference): void {
            $current = Order::query()->lockForUpdate()->findOrFail($order->id);
            $refund = $current->transactions()->where('reference', self::refundReference($current))->first();

            if ($refund?->status === TransactionStatus::REFUNDED && ($refund->payload['external_reference'] ?? null) === $reference) {
                return;
            }
            $failedDelivery = $current->status === OrderStatus::DELIVERY_FAILED;
            if ((! $failedDelivery && $current->status !== OrderStatus::CANCELLED)
                || $refund?->status !== TransactionStatus::REFUND_PENDING) {
                throw ValidationException::withMessages(['action' => 'This order has no pending refund to record.']);
            }

            self::completeRefund($current, $refund, $admin, $reference);
            $current->update([
                'payment_status' => ($refund->payload['partial'] ?? false) ? PaymentStatus::PARTIALLY_REFUNDED : PaymentStatus::REFUNDED,
            ]);
            $message = new CustomerOrderUpdate(
                $current,
                'Refund completed',
                $failedDelivery ? 'The refund for your unsuccessful delivery has been recorded.'
                    : 'The refund for your cancelled order has been recorded.',
                refund: $refund,
            );
            $message->dispatch($current->user, push: $failedDelivery);
        }, attempts: 3);
    }

    public static function completeRefund(Order $order, Transaction $refund, Admin $admin, string $reference): void
    {
        if ($refund->gateway === PaymentGateway::STRIPE) {
            throw ValidationException::withMessages(['action' => 'Stripe confirms this refund automatically.']);
        }

        $usedReference = $order->transactions()
            ->where('status', TransactionStatus::REFUNDED)->get()
            ->contains(fn (Transaction $transaction) => strcasecmp($transaction->payload['external_reference'] ?? '', $reference) === 0);
        if ($usedReference) {
            throw ValidationException::withMessages(['refund_reference' => 'This refund reference has already been recorded for the order.']);
        }

        $refund->update([
            'status' => TransactionStatus::REFUNDED,
            'payload' => [
                ...($refund->payload ?? []),
                'external_reference' => $reference,
                'recorded_by_admin_id' => $admin->id,
            ],
        ]);
    }

    private function voidUncollectedCash(Order $order): void
    {
        if ($order->payment_method === PaymentMethod::COD && $order->checkout_token !== null && $order->payment_status === PaymentStatus::UNPAID) {
            $order->transactions()->where('gateway', PaymentGateway::COD)->where('status', TransactionStatus::PENDING)
                ->update(['status' => TransactionStatus::FAILED]);
        }
    }

    private function restoreStock(Order $order): void
    {
        if ($order->checkout_token === null) {
            return;
        }

        $reservation = CheckoutReservation::query()->where('token', $order->checkout_token)
            ->where('user_id', $order->user_id)->where('status', CheckoutReservation::CONSUMED)
            ->lockForUpdate()->first();

        if (! $reservation) {
            return;
        }

        $warehouse = Warehouse::query()->findOrFail($reservation->warehouse_id);
        $items = $reservation->items()->get();
        $variants = $this->reservations->lockVariants($items->pluck('product_variant_id')->filter());
        foreach ($items as $item) {
            if ($variant = $variants->get($item->product_variant_id)) {
                $this->stock->restoreSale($variant, $warehouse, $item->batch_allocations);
            }
        }

        $reservation->update(['status' => CheckoutReservation::RELEASED]);
    }
}
