<?php

namespace App\Http\Controllers;

use App\Constants\OrderStatus;
use App\Constants\PaymentMethod;
use App\Constants\PaymentStatus;
use App\Homepage\Catalogue;
use App\Models\Order;
use App\Models\OrderProduct;
use App\Models\ProductVariant;
use App\Models\User;
use App\Models\UserAddress;
use App\Notifications\CustomerOrderPush;
use App\Orders\OrderInvoice;
use App\Orders\OrderResolution;
use App\Orders\OrderReturns;
use App\Support\OrderNumber;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CustomerOrderController extends Controller
{
    public function index(Request $request): Response
    {
        return Inertia::render('customer-orders/index', [
            'orders' => $request->user('web')->orders()
                ->withCount('items')
                ->with(['items' => fn ($items) => $items->select('id', 'order_id', 'product_name', 'variant_name', 'quantity')
                    ->addSelect(['image_path' => $this->itemImagePath()])
                    ->orderBy('id')->limit(1)])
                ->latest()
                ->orderByDesc('id')
                ->simplePaginate(12)
                ->through(fn (Order $order) => [
                    ...$this->summary($order),
                    'itemsCount' => $order->items_count,
                    'previewItems' => $order->items->map(fn (OrderProduct $item) => [
                        'id' => $item->id,
                        'name' => $item->product_name,
                        'variant_name' => $item->variant_name,
                        'quantity' => $item->quantity,
                        'image' => get_file_asset($item->image_path),
                    ]),
                ]),
        ]);
    }

    public function show(Request $request, string $orderNumber): Response
    {
        $order = $this->customerOrder($request, $orderNumber)->firstOrFail();

        return Inertia::render('customer-orders/show', [
            'pushPublicKey' => fn () => CustomerOrderPush::publicKey(),
            'order' => fn () => $this->orderDetails($order),
            'invoice' => fn () => $this->invoiceDetails($order),
        ]);
    }

    private function orderDetails(Order $order): array
    {
        $order->load([
            'warehouse:id,timezone',
            'returns.refund',
            'items.variant:id,product_id,is_active',
            'items.variant.product:id,is_active',
            'items' => fn ($items) => $items->orderBy('id')
                ->addSelect(['image_path' => $this->itemImagePath()]),
        ]);
        $paymentMethod = PaymentMethod::label($order->payment_method) ?? $order->legacy_payment_method;

        $refund = $order->transactions()->where('reference', OrderResolution::refundReference($order))->first();
        $returnQuantities = OrderReturns::canRequest($order) ? OrderReturns::availableQuantities($order) : [];
        $stopped = in_array($order->status, [OrderStatus::CANCELLED, OrderStatus::REJECTED, OrderStatus::DELIVERY_FAILED], true);
        $deliveryClosed = $stopped || $order->status === OrderStatus::DELIVERED || $order->delivered_at !== null;

        return [
            ...$this->summary($order),
            'timeZone' => $order->deliveryTimeZone(),
            'awaitingReview' => OrderStatus::needsReview($order->status),
            'testPayment' => in_array($order->payment_status, [PaymentStatus::TEST_PAID, PaymentStatus::TEST_REFUNDED, PaymentStatus::TEST_PARTIALLY_REFUNDED], true),
            'cancellationReason' => $order->cancellation_reason,
            'canCancel' => OrderResolution::allowed($order),
            'returns' => $order->returns->map(OrderReturns::details(...)),
            'returnQuantities' => $returnQuantities,
            'returnRequestKey' => $returnQuantities === [] ? null : (string) Str::uuid(),
            'progress' => $this->progress($order, $stopped),
            'deliveryFailure' => $order->delivery_failed_at ? [
                'reason' => $order->delivery_failure_reason,
                'date' => $order->delivery_failed_at->toISOString(),
            ] : null,
            'refund' => OrderResolution::refundDetails($refund),
            'shippingAddress' => Arr::only($order->shipping_address, [
                ...UserAddress::DISPLAY_FIELDS, 'address_type', 'country_name', 'delivery_instructions',
            ]),
            'subtotal' => $order->subtotal,
            'discountCode' => $order->discount_code,
            'discountAmount' => $order->discount_amount,
            'tax' => $order->taxDetails(),
            'shippingAmount' => $order->shipping_amount,
            'deliveryArea' => $order->shipping_address['delivery_area'] ?? null,
            'deliveryClosed' => $deliveryClosed,
            'deliveryEstimate' => $deliveryClosed ? null : $this->deliveryEstimate($order),
            'items' => $order->items->map(fn (OrderProduct $item) => [
                ...$item->only(['id', 'product_name', 'variant_name', 'quantity', 'total_price']),
                'image' => get_file_asset($item->image_path),
                'href' => $item->variant?->product?->is_active ? route('products.show', [
                    'id' => $item->variant->product_id,
                    'variant' => $item->variant->is_active ? $item->variant->id : null,
                ], false) : null,
            ]),
            'payment' => [
                'status' => PaymentStatus::label($order->payment_status),
                'method' => $paymentMethod,
                'reference' => $order->payment_reference,
            ],
            'shipment' => $order->shipped_at || $order->shipping_carrier || $order->tracking_number || $order->tracking_url
                ? [
                    'carrier' => $order->shipping_carrier,
                    'trackingNumber' => $order->tracking_number,
                    'trackingUrl' => Validator::make(['url' => $order->tracking_url], ['url' => 'nullable|url:http,https'])->passes()
                        ? $order->tracking_url : null,
                ]
                : null,
        ];
    }

    /** @return array{status: 'ready'|'preparing'|'waiting'|'failed'|'unavailable', url: string|null} */
    private function invoiceDetails(Order $order): array
    {
        if ($order->invoice_generated_at) {
            return [
                'status' => 'ready',
                'url' => route('customer.orders.invoice', ['orderNumber' => $order->order_number], false),
            ];
        }

        if ($order->invoice_failed_at) {
            return ['status' => 'failed', 'url' => null];
        }

        if ($order->hasBeenConfirmed()) {
            OrderInvoice::enqueue($order);

            return ['status' => 'preparing', 'url' => null];
        }

        $waiting = OrderStatus::needsReview($order->status) || $order->status === OrderStatus::AWAITING_PAYMENT;

        return ['status' => $waiting ? 'waiting' : 'unavailable', 'url' => null];
    }

    public function invoice(Request $request, string $orderNumber, OrderInvoice $invoice): StreamedResponse
    {
        return $invoice->download($this->customerOrder($request, $orderNumber)->firstOrFail());
    }

    public function cancel(Request $request, string $orderNumber, OrderResolution $resolution): RedirectResponse
    {
        $order = $this->customerOrder($request, $orderNumber)->firstOrFail();
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);
        $resolution->cancel($order, $request->user('web'), $data['reason']);
        Inertia::flash('success', 'Order cancelled.');

        return to_route('customer.orders.show', ['orderNumber' => $order->order_number], 303);
    }

    public function requestReturn(Request $request, string $orderNumber, OrderReturns $returns): RedirectResponse
    {
        $order = $this->customerOrder($request, $orderNumber)->firstOrFail();
        $data = $request->validate([
            'request_key' => ['required', 'uuid'],
            'reason' => ['required', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*' => ['required', 'integer', 'min:0'],
        ]);
        $returns->request($order, $request->user('web'), $data['request_key'], $data['reason'], $data['items']);
        Inertia::flash('success', 'Return request submitted.');

        return to_route('customer.orders.show', ['orderNumber' => $order->order_number], 303);
    }

    /** @return HasMany<Order, User> */
    private function customerOrder(Request $request, string $orderNumber): HasMany
    {
        $currentNumber = OrderNumber::current($orderNumber);

        return $request->user('web')->orders()
            ->where(fn ($orders) => $orders->where('order_number', $currentNumber)->orWhere('previous_order_number', $orderNumber))
            ->orderByRaw('case when order_number = ? then 0 else 1 end', [$currentNumber]);
    }

    /** @return list<array{label: string, date: string|null, state: string}> */
    private function progress(Order $order, bool $stopped): array
    {
        $latest = match (true) {
            $order->delivered_at !== null || $order->status === OrderStatus::DELIVERED => 4,
            $order->out_for_delivery_at !== null => 3,
            $order->shipped_at !== null || in_array($order->status, [OrderStatus::SHIPPED, OrderStatus::DELIVERY_FAILED], true) => 2,
            $order->confirmed_at !== null || OrderStatus::awaitsShipment($order->status) => 1,
            default => 0,
        };
        $events = [
            'Placed' => $order->created_at,
            'Confirmed' => $order->confirmed_at,
            'Shipped' => $order->shipped_at,
            'Out for delivery' => $order->out_for_delivery_at,
            'Delivered' => $order->delivered_at,
        ];
        $progress = [];
        foreach ($events as $label => $date) {
            $step = count($progress);
            $progress[] = [
                'label' => $label,
                'date' => $date?->toIso8601String(),
                'state' => match (true) {
                    $step > $latest => $stopped ? 'stopped' : 'upcoming',
                    $step === $latest && ! $stopped => 'current',
                    default => 'complete',
                },
            ];
        }

        return $progress;
    }

    /** @return array{start: string, end: string}|null */
    private function deliveryEstimate(Order $order): ?array
    {
        if ($order->created_at === null || $order->delivery_min_days === null || $order->delivery_max_days === null) {
            return null;
        }

        $placed = $order->created_at->toImmutable()->setTimezone($order->deliveryTimeZone());

        return [
            'start' => $placed->addDays($order->delivery_min_days)->toDateString(),
            'end' => $placed->addDays($order->delivery_max_days)->toDateString(),
        ];
    }

    /** @return Builder<ProductVariant> */
    private function itemImagePath(): Builder
    {
        return ProductVariant::query()
            ->select(['path' => Catalogue::variantPhotoPath()])
            ->whereColumn('product_variants.id', 'order_products.product_variant_id')
            ->limit(1);
    }

    /** @return array{number: string, status: string, createdAt: string|null, total: string, currency: string} */
    private function summary(Order $order): array
    {
        return [
            'number' => $order->order_number,
            'status' => $order->customerStatusLabel(),
            'createdAt' => $order->created_at?->toISOString(),
            'total' => $order->total_amount,
            'currency' => $order->currency_code,
        ];
    }
}
