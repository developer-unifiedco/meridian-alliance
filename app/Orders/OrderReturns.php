<?php

namespace App\Orders;

use App\Constants\OrderStatus;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Models\Admin;
use App\Models\Order;
use App\Models\OrderProduct;
use App\Models\OrderReturn;
use App\Models\Transaction;
use App\Models\User;
use App\Notifications\AdminNotifications;
use App\Notifications\CustomerOrderUpdate;
use App\Notifications\OrderAttention;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class OrderReturns
{
    private const array REFUND_STATUSES = [TransactionStatus::REFUND_PENDING, TransactionStatus::REFUNDED, TransactionStatus::TEST_REFUNDED];

    private const array TEST_STATUSES = [PaymentStatus::TEST_PAID, PaymentStatus::TEST_PARTIALLY_REFUNDED, PaymentStatus::TEST_REFUNDED];

    public function __construct(private OrderResolution $resolution) {}

    /** @param array<array-key, int|numeric-string> $quantities */
    public function request(Order $order, User $customer, string $key, string $reason, array $quantities): void
    {
        DB::transaction(function () use ($order, $customer, $key, $reason, $quantities): void {
            $current = Order::query()->lockForUpdate()->findOrFail($order->id);
            abort_unless($current->user_id === $customer->id, 404);
            if ($current->returns()->where('request_key', $key)->exists()) {
                return;
            }
            if (! self::canRequest($current)) {
                throw ValidationException::withMessages(['items' => 'Return requests are available for delivered orders with no open return.']);
            }

            $available = self::availableQuantities($current);
            $lines = $current->items->keyBy('id');
            $items = [];
            foreach ($quantities as $id => $quantity) {
                if (! ctype_digit((string) $id) || ! isset($available[$id]) || $quantity > $available[$id]) {
                    throw ValidationException::withMessages(['items' => 'Choose quantities available on this order.']);
                }
                if ((int) $quantity > 0) {
                    $line = $lines[$id];
                    $items[] = [
                        'id' => $line->id, 'quantity' => (int) $quantity,
                        'name' => $line->product_name, 'variant' => $line->variant_name,
                    ];
                }
            }
            if ($items === []) {
                throw ValidationException::withMessages(['items' => 'Enter a quantity for at least one item.']);
            }

            $return = $current->returns()->create(['status' => OrderReturn::REQUESTED, 'request_key' => $key, 'reason' => $reason, 'items' => $items]);
            AdminNotifications::dispatch(new OrderAttention($current->order_number, 'Return requested', isReturn: true));
            (new CustomerOrderUpdate($current, 'Return requested', 'We received your return request. You can follow its progress in My Orders.', $return))->dispatch($customer);
        }, attempts: 3);
    }

    public function review(Order $order, int $returnId, Admin $admin, bool $approve, string $message): void
    {
        DB::transaction(function () use ($order, $returnId, $admin, $approve, $message): void {
            $current = Order::query()->lockForUpdate()->findOrFail($order->id);
            $return = $current->returns()->findOrFail($returnId);
            $status = $approve ? OrderReturn::APPROVED : OrderReturn::DECLINED;
            if ($return->status === $status) {
                return;
            }
            $this->requireStatus($return, OrderReturn::REQUESTED);
            $return->update(['status' => $status, 'customer_message' => $message, 'reviewed_by_admin_id' => $admin->id]);
            (new CustomerOrderUpdate($current, $approve ? 'Return approved' : 'Return declined', $message, $return))->dispatch($current->user);
        }, attempts: 3);
    }

    public function finish(Order $order, int $returnId, Admin $admin, string $amount, ?string $message): void
    {
        DB::transaction(function () use ($order, $returnId, $admin, $amount, $message): void {
            $current = Order::query()->with('transactions')->lockForUpdate()->findOrFail($order->id);
            $return = $current->returns()->findOrFail($returnId);
            if ($return->status === OrderReturn::COMPLETED) {
                return;
            }
            $this->requireStatus($return, OrderReturn::APPROVED);
            $amount = self::minor($amount);
            if ($amount > self::remaining($current)) {
                throw ValidationException::withMessages(['refund_amount' => 'Enter an amount within the remaining refundable balance, excluding the delivery fee.']);
            }

            $test = self::isTest($current);
            $refund = $amount > 0 ? $this->resolution->createRefund(
                $current, self::decimal($amount), $test, reference: 'RETURN-'.$return->id.'-'.$current->order_number,
            ) : null;
            $return->update([
                'status' => OrderReturn::COMPLETED, 'completed_by_admin_id' => $admin->id,
                'refund_transaction_id' => $refund?->id, 'customer_message' => $message,
            ]);
            if ($refund && $test) {
                $this->updatePaymentStatus($current);
            }
            $body = match (true) {
                $refund === null => 'Your return is complete.',
                $test => 'Your test refund is complete.',
                default => 'Your return is complete and your refund is pending.',
            };
            (new CustomerOrderUpdate($current, 'Return completed', $body, $return, $refund))->dispatch($current->user);
        }, attempts: 3);
    }

    public function recordRefund(Order $order, int $returnId, Admin $admin, string $reference): void
    {
        DB::transaction(function () use ($order, $returnId, $admin, $reference): void {
            $current = Order::query()->lockForUpdate()->findOrFail($order->id);
            $return = $current->returns()->with('refund')->findOrFail($returnId);
            $refund = $return->refund;
            if ($refund?->status === TransactionStatus::REFUNDED && ($refund->payload['external_reference'] ?? null) === $reference) {
                return;
            }
            if ($refund?->status !== TransactionStatus::REFUND_PENDING) {
                throw ValidationException::withMessages(['action' => 'This return has no pending refund.']);
            }

            OrderResolution::completeRefund($current, $refund, $admin, $reference);
            $this->updatePaymentStatus($current);
            (new CustomerOrderUpdate($current, 'Refund completed', 'Your return refund has been recorded.', $return, $refund))->dispatch($current->user);
        }, attempts: 3);
    }

    public static function canRequest(Order $order): bool
    {
        return $order->status === OrderStatus::DELIVERED
            && ! $order->returns->contains(fn (OrderReturn $return) => in_array($return->status, OrderReturn::OPEN, true));
    }

    /** @return array<int, int> */
    public static function availableQuantities(Order $order): array
    {
        $used = [];
        foreach ($order->returns->where('status', '!=', OrderReturn::DECLINED) as $return) {
            foreach ($return->items as $item) {
                $used[$item['id']] = ($used[$item['id']] ?? 0) + $item['quantity'];
            }
        }

        return $order->items->mapWithKeys(fn (OrderProduct $item) => [
            $item->id => max(0, $item->quantity - ($used[$item->id] ?? 0)),
        ])->all();
    }

    /** @return array<string, mixed> */
    public static function details(OrderReturn $return): array
    {
        return [
            'id' => $return->id,
            'status' => $return->status,
            'items' => $return->items,
            'reason' => $return->reason,
            'customerMessage' => $return->customer_message,
            'createdAt' => $return->created_at->toISOString(),
            'refund' => OrderResolution::refundDetails($return->refund),
        ];
    }

    public static function refundLimit(Order $order): string
    {
        return self::decimal(self::remaining($order));
    }

    private function updatePaymentStatus(Order $order): void
    {
        $test = self::isTest($order);
        $paid = self::captured($order);
        $refunded = self::refunded($order->load('transactions'), [$test ? TransactionStatus::TEST_REFUNDED : TransactionStatus::REFUNDED]);
        $order->update(['payment_status' => match (true) {
            $test && $refunded >= $paid => PaymentStatus::TEST_REFUNDED,
            $test => PaymentStatus::TEST_PARTIALLY_REFUNDED,
            $refunded >= $paid => PaymentStatus::REFUNDED,
            default => PaymentStatus::PARTIALLY_REFUNDED,
        }]);
    }

    private static function remaining(Order $order): int
    {
        $deliveryFee = max(0, self::minor($order->shipping_amount));

        return max(0, self::captured($order) - $deliveryFee - self::refunded($order, self::REFUND_STATUSES));
    }

    private static function captured(Order $order): int
    {
        if (! self::isTest($order) && ! in_array($order->payment_status, [PaymentStatus::PAID, PaymentStatus::PARTIALLY_REFUNDED, PaymentStatus::REFUNDED], true)) {
            return 0;
        }
        $payments = $order->transactions->where('status', self::isTest($order) ? TransactionStatus::TEST_PAID : TransactionStatus::PAID);
        $total = self::minor($order->total_amount);
        if ($payments->isEmpty()) {
            return $total;
        }

        return min($total, $payments->sum(fn (Transaction $transaction) => self::minor($transaction->amount)));
    }

    /** @param list<int> $statuses */
    private static function refunded(Order $order, array $statuses): int
    {
        return $order->transactions->whereIn('status', $statuses)
            ->sum(fn (Transaction $transaction) => self::minor($transaction->amount));
    }

    private static function isTest(Order $order): bool
    {
        return in_array($order->payment_status, self::TEST_STATUSES, true);
    }

    private static function minor(string $amount): int
    {
        return (int) round((float) $amount * 1000);
    }

    private static function decimal(int $amount): string
    {
        return number_format($amount / 1000, 3, '.', '');
    }

    private function requireStatus(OrderReturn $return, string $status): void
    {
        if ($return->status !== $status) {
            throw ValidationException::withMessages(['action' => 'This return has changed. Reopen the order to see its current status.']);
        }
    }
}
