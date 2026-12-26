<?php

namespace App\Notifications;

use App\Constants\OrderStatus;
use App\Constants\PaymentMethod;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Models\Order;
use App\Models\OrderProduct;
use App\Models\OrderReturn;
use App\Models\Transaction;
use App\Support\CurrencyPrecision;
use Illuminate\Support\Facades\Validator;

final class OrderMailDetails
{
    public readonly array $summary;

    public readonly array $items;

    public readonly array $totals;

    public readonly array $delivery;

    public readonly array $address;

    public readonly array $returnItems;

    public readonly array $resolution;

    public readonly ?string $trackingUrl;

    public readonly ?string $warehouse;

    public function __construct(Order $order, ?OrderReturn $return = null, ?Transaction $refund = null)
    {
        $precision = CurrencyPrecision::for($order->currency_code);
        $amount = fn (string $value): string => $order->currency_code.' '.number_format((float) $value, $precision);
        $timezone = $order->deliveryTimeZone();
        $placed = $order->created_at?->toImmutable()->setTimezone($timezone);
        $tax = $order->taxDetails();
        $address = $order->shipping_address ?? [];

        $this->summary = array_filter([
            'Order placed' => $placed?->format('j M Y'),
            'Order status' => $order->customerStatusLabel(),
            'Payment method' => PaymentMethod::label($order->payment_method) ?? $order->legacy_payment_method,
            'Payment status' => PaymentStatus::label($order->payment_status),
        ], filled(...));
        $this->items = $order->items()->orderBy('id')->get()->map(fn (OrderProduct $item): array => [
            'name' => $item->product_name,
            'variant' => $item->variant_name,
            'sku' => $item->sku,
            'quantity' => $item->quantity,
            'unitPrice' => $amount($item->unit_price),
            'total' => $amount($item->total_price),
        ])->all();
        $this->totals = array_filter([
            'Subtotal' => $amount($order->subtotal),
            ($order->discount_code ? 'Discount ('.$order->discount_code.')' : 'Discount') => (float) $order->discount_amount > 0
                ? '−'.$amount($order->discount_amount) : null,
            'Delivery' => $amount($order->shipping_amount),
            ($tax ? 'Tax ('.$tax['name'].')' : 'Tax') => $tax ? $amount($tax['amount']) : null,
            'Order total' => $amount($order->total_amount),
            'Due on delivery' => $order->payment_method === PaymentMethod::COD && $order->payment_status === PaymentStatus::UNPAID
                ? $amount($order->total_amount) : null,
        ], filled(...));

        $estimate = null;
        if ($placed !== null && $order->delivery_min_days !== null && $order->delivery_max_days !== null
            && in_array($order->status, [...OrderStatus::PENDING_SHIPMENT_STATUSES, OrderStatus::SHIPPED], true)) {
            $start = $placed->addDays($order->delivery_min_days)->format('j M Y');
            $end = $placed->addDays($order->delivery_max_days)->format('j M Y');
            $estimate = $start === $end ? $start : $start.' to '.$end;
        }
        $this->delivery = array_filter([
            'Delivery area' => $address['delivery_area'] ?? $address['area'] ?? null,
            'Country' => $address['country_name'] ?? $address['country_code'] ?? null,
            'Estimated delivery' => $estimate,
            'Dispatched on' => $order->shipped_at?->toImmutable()->setTimezone($timezone)->format('j M Y'),
            'Delivered on' => $order->delivered_at?->toImmutable()->setTimezone($timezone)->format('j M Y'),
            'Delivery carrier' => $order->shipping_carrier,
            'Tracking number' => $order->tracking_number,
        ], filled(...));
        $this->address = $order->deliveryAddressLines();
        $this->warehouse = $order->warehouse?->name;
        $this->trackingUrl = Validator::make(['url' => $order->tracking_url], ['url' => 'nullable|url:http,https'])->passes()
            ? $order->tracking_url : null;

        $this->returnItems = $return?->items ?? [];
        $this->resolution = array_filter([
            'Cancellation reason' => $order->cancellation_reason,
            'Delivery issue' => $order->delivery_failure_reason,
            'Return reference' => $return ? '#'.$return->id : null,
            'Return status' => $return ? ucfirst($return->status) : null,
            'Reason for return' => $return?->reason,
            'Refund status' => $refund ? TransactionStatus::label($refund->status) : null,
            'Refund amount' => $refund ? $amount($refund->amount) : null,
            'Delivery fee excluded from refund' => isset($refund->payload['delivery_charge_excluded'])
                ? $amount($refund->payload['delivery_charge_excluded']) : null,
            'Refund reference' => $refund?->payload['external_reference'] ?? null,
        ], filled(...));
    }
}
