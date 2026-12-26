<?php

namespace App\Checkout;

use App\Constants\OrderStatus;
use App\Constants\PaymentMethod;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Inventory\StockLevels;
use App\Models\CheckoutReservation;
use App\Models\Order;
use App\Models\User;
use App\Models\Warehouse;
use App\Notifications\AdminNotifications;
use App\Notifications\CustomerOrderUpdate;
use App\Notifications\NewOrderPlaced;
use App\Notifications\OrderConfirmation;
use App\Orders\OrderInvoice;
use App\Support\OrderNumber;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Throwable;

final class CheckoutOrders
{
    public function __construct(private CheckoutReservations $reservations, private StockLevels $stock) {}

    /** Call while holding the reservation lock in the current transaction. */
    public function create(CheckoutReservation $reservation, User $customer, array $address, array $summary, int $method, ?int $gateway, string $prefix): Order
    {
        $sequence = DB::table('order_number_sequence')->where('id', 1);
        $sequence->increment('last_number');
        $number = OrderNumber::PREFIX.$sequence->soleValue('last_number');
        $reference = $prefix.'-'.$number;
        $tax = $summary['tax'];

        $order = $customer->orders()->create([
            'warehouse_id' => $reservation->warehouse_id,
            'currency_code' => $summary['currency'] ?? 'QAR',
            'order_number' => $number,
            'checkout_token' => $reservation->token,
            'status' => OrderStatus::AWAITING_PAYMENT,
            'payment_status' => PaymentStatus::PENDING,
            'payment_method' => $method,
            'payment_reference' => $reference,
            'user_address_id' => $address['id'],
            'shipping_address' => Arr::except($address, ['id', 'complete', 'deliveryIssue', 'delivery_area_key']),
            'subtotal' => number_format($summary['subtotal'] / 1000, 3, '.', ''),
            'delivery_min_days' => $summary['deliveryEstimate']['min'],
            'delivery_max_days' => $summary['deliveryEstimate']['max'],
            'discount_code' => $summary['discountCode'] ?? null,
            'discount_amount' => number_format(($summary['discountAmount'] ?? 0) / 1000, 3, '.', ''),
            'shipping_amount' => number_format($summary['deliveryAmount'] / 1000, 3, '.', ''),
            'tax_name' => $tax['name'] ?? null,
            'tax_purpose' => $tax['purpose'] ?? null,
            'tax_rate' => $tax['rate'] ?? null,
            'tax_amount' => number_format(($tax['amount'] ?? 0) / 1000, 3, '.', ''),
            'free_delivery_threshold' => $summary['freeDeliveryThreshold'],
            'total_amount' => number_format($summary['total'] / 1000, 3, '.', ''),
        ]);

        $order->items()->createMany(array_map(fn (array $line) => [
            'product_variant_id' => $line['variantId'],
            'product_name' => $line['productName'],
            'variant_name' => $line['variantName'],
            'sku' => $line['sku'],
            'quantity' => $line['quantity'],
            'unit_price' => $line['price'],
            'total_price' => number_format($line['unitAmount'] * $line['quantity'] / 1000, 3, '.', ''),
        ], $summary['items']));

        if ($gateway !== null) {
            $order->transactions()->create([
                'user_id' => $customer->id,
                'reference' => $reference,
                'gateway' => $gateway,
                'status' => TransactionStatus::PENDING,
                'amount' => $order->total_amount,
            ]);
        }

        if (in_array($method, [PaymentMethod::ONLINE, PaymentMethod::TEST_CARD], true)) {
            (new CustomerOrderUpdate(
                $order,
                'Order awaiting payment',
                'Payment is pending. Open your order to check its current status.',
            ))->queueMail($customer);
        }

        return $order;
    }

    /** Check every line before deducting any stock. Caller holds the reservation and order locks. */
    public function allocate(CheckoutReservation $reservation, Order $order): bool
    {
        $items = $reservation->items()->get();
        $variants = $this->reservations->lockVariants($items->pluck('product_variant_id')->filter());
        $warehouse = Warehouse::query()->findOrFail($reservation->warehouse_id);
        if ($items->isEmpty()) {
            return false;
        }
        foreach ($items as $item) {
            $variant = $variants->get($item->product_variant_id);
            if (! $variant || $this->stock->physicalQuantity($variant, $warehouse)
                - CheckoutReservations::reservedQuantity($variant->id, $warehouse->id, $reservation->id) < $item->quantity) {
                return false;
            }
        }

        $reservation->update(['status' => CheckoutReservation::CONSUMED]);
        DB::afterCommit(static function () use ($reservation): void {
            try {
                DB::table('storefront_cart_activity')->where('checkout_key', hash('sha256', $reservation->token))->delete();
            } catch (Throwable $error) {
                report($error);
            }
        });
        $lines = $order->items()->get()->keyBy('product_variant_id');
        foreach ($items as $item) {
            $allocations = $this->stock->sell($variants->get($item->product_variant_id), $warehouse, $item->quantity);
            $item->update(['batch_allocations' => $allocations]);
            $lines->get($item->product_variant_id)->update(['batch_allocations' => $allocations]);
        }

        return true;
    }

    public function confirm(Order $order, int $paymentStatus): void
    {
        $order->update([
            'status' => OrderStatus::CONFIRMED,
            'confirmed_at' => $order->confirmed_at ?? now(),
            'payment_status' => $paymentStatus,
        ]);
        OrderInvoice::enqueue($order);
        AdminNotifications::dispatch(new NewOrderPlaced($order->order_number, $order->total_amount, $order->currency_code));
        $update = new CustomerOrderUpdate(
            $order,
            'Order confirmed',
            match ($paymentStatus) {
                PaymentStatus::UNPAID => 'Your order is confirmed. Pay the total when it arrives.',
                PaymentStatus::TEST_PAID => 'Your test payment was recorded and your order is confirmed.',
                default => 'Your order is confirmed and will be prepared for dispatch.',
            },
        );
        DB::afterCommit(function () use ($order, $update): void {
            try {
                $order->user->notifyNow($update);
            } catch (Throwable $exception) {
                report($exception);
            }
        });
        $update->queueMail($order->user, $paymentStatus === PaymentStatus::TEST_PAID ? null : new OrderConfirmation(
            $order->order_number, $order->currency_code, $order->total_amount, $paymentStatus === PaymentStatus::UNPAID,
            $update->details,
        ));
    }
}
