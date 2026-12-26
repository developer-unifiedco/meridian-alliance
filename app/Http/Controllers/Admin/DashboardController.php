<?php

namespace App\Http\Controllers\Admin;

use App\Constants\OrderStatus;
use App\Constants\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Models\Batch;
use App\Models\Country;
use App\Models\Order;
use App\Models\OrderProduct;
use App\Models\Stock;
use App\Models\Warehouse;
use App\Support\AdminWarehouse;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    private const string STORE_TIMEZONE = 'Asia/Qatar';

    public function __invoke(Request $request): Response
    {
        $asOf = CarbonImmutable::now();
        $days = $request->integer('days', 7);
        $days = in_array($days, [7, 14, 30], true) ? $days : 7;

        $currencies = Country::query()->toBase()->select('currency_code')
            ->union(Order::query()->toBase()->select('currency_code'))->pluck('currency_code')->sort()->values();
        $requested = $request->string('currency')->toString();
        $currency = $currencies->contains($requested) ? $requested : ($currencies->contains('QAR') ? 'QAR' : ($currencies->first() ?? 'QAR'));

        return Inertia::render('admin/dashboard', [
            'currencies' => $currencies,
            'sales' => fn () => $this->sales($asOf, $days, $currency),
            'stats' => fn () => $this->inventory(AdminWarehouse::fromRequest($request)->current),
            'recentOrders' => fn () => $this->recentOrders(),
            'updatedAt' => $asOf->toISOString(),
            'storeTimezone' => self::STORE_TIMEZONE,
        ]);
    }

    private function sales(CarbonImmutable $asOf, int $days, string $currency): array
    {
        $start = $asOf->setTimezone(self::STORE_TIMEZONE)->startOfDay()->subDays($days - 1);
        $orders = Order::query()->where('currency_code', $currency)->whereBetween('created_at', [$start->utc(), $asOf->utc()]);
        $paidOrders = (clone $orders)->where('payment_status', PaymentStatus::PAID)->select('id');

        $series = [];
        $dateBounds = [];
        $dayCases = [];
        for ($offset = 0; $offset < $days; $offset++) {
            $day = $start->addDays($offset);
            $series[$offset] = ['date' => $day->toDateString(), 'revenue' => 0, 'orders' => 0, 'paidOrders' => 0];

            if ($offset < $days - 1) {
                $dayCases[] = "WHEN created_at < ? THEN {$offset}";
                $dateBounds[] = $day->addDay()->utc();
            }
        }

        $datedOrders = (clone $orders)
            ->select('status', 'payment_status', 'total_amount')
            ->selectRaw('CASE '.implode(' ', $dayCases).' ELSE '.($days - 1).' END as sale_day', $dateBounds);
        $dailyTotals = DB::query()->fromSub($datedOrders, 'daily_orders')
            ->select('sale_day', 'status', 'payment_status')
            ->selectRaw('COUNT(*) as order_count, SUM(total_amount) as order_total')
            ->groupBy('sale_day', 'status', 'payment_status')
            ->get();

        $orderStatuses = array_fill_keys(array_keys(OrderStatus::labels()), 0);
        $paymentStatuses = array_fill_keys(array_keys(PaymentStatus::labels()), 0);
        foreach ($dailyTotals as $row) {
            $orderCount = (int) $row->order_count;
            $series[$row->sale_day]['orders'] += $orderCount;
            $orderStatuses[$row->status] = ($orderStatuses[$row->status] ?? 0) + $orderCount;
            $paymentStatuses[$row->payment_status] = ($paymentStatuses[$row->payment_status] ?? 0) + $orderCount;
            if ((int) $row->payment_status === PaymentStatus::PAID) {
                $series[$row->sale_day]['paidOrders'] += $orderCount;
                $series[$row->sale_day]['revenue'] = round($series[$row->sale_day]['revenue'] + (float) $row->order_total, 3);
            }
        }

        $soldItems = OrderProduct::query()->whereIn('order_id', $paidOrders);
        $topProducts = (clone $soldItems)->select('product_name')
            ->selectRaw('SUM(quantity) as units, SUM(total_price) as sales')
            ->groupBy('product_name')
            ->orderByDesc('units')
            ->orderByDesc('sales')
            ->orderBy('product_name')
            ->limit(5)
            ->toBase()
            ->get()
            ->map(fn (object $product): array => [
                'name' => $product->product_name,
                'units' => (int) $product->units,
                'sales' => round((float) $product->sales, 3),
            ]);

        return [
            'days' => $days,
            'currency' => $currency,
            'orderCount' => array_sum($orderStatuses),
            'paidOrderCount' => $paymentStatuses[PaymentStatus::PAID],
            'paidRevenue' => round(array_sum(array_column($series, 'revenue')), 3),
            'unitsSold' => (int) $soldItems->sum('quantity'),
            'customerCount' => $orders->distinct()->count('user_id'),
            'dailyRevenue' => $series,
            'orderStatuses' => $this->statusBreakdown($orderStatuses, OrderStatus::labels()),
            'paymentStatuses' => $this->statusBreakdown($paymentStatuses, PaymentStatus::labels()),
            'topProducts' => $topProducts,
        ];
    }

    private function statusBreakdown(array $counts, array $labels): array
    {
        $breakdown = [];
        foreach ($counts as $status => $count) {
            $breakdown[] = ['id' => $status, 'label' => $labels[$status] ?? "Status {$status}", 'count' => $count];
        }

        return $breakdown;
    }

    private function inventory(?Warehouse $warehouse): array
    {
        $stockQuery = Stock::query()->where('warehouse_id', $warehouse?->id)->withSellableQuantity();
        $stocks = DB::query()->fromSub($stockQuery, 'warehouse_stock')
            ->selectRaw('COALESCE(SUM(sellable_quantity), 0) as units, COUNT(*) as tracked_skus')
            ->selectRaw('COUNT(CASE WHEN sellable_quantity <= low_stock_threshold THEN 1 END) as low_stock')
            ->first();

        return [
            'totalStockUnits' => (int) $stocks->units,
            'lowStockCount' => (int) $stocks->low_stock,
            'trackedSkuCount' => (int) $stocks->tracked_skus,
            'expiringSoonCount' => Batch::query()->where('warehouse_id', $warehouse?->id)->unexpired($warehouse, months: 6)->where('quantity', '>', 0)
                ->count(),
        ];
    }

    private function recentOrders(): array
    {
        return Order::query()
            ->with('user:id,name')
            ->latest()
            ->orderByDesc('id')
            ->limit(8)
            ->get(['id', 'order_number', 'user_id', 'shipping_address', 'status', 'out_for_delivery_at', 'payment_status', 'total_amount', 'currency_code', 'created_at', ...Order::TAX_COLUMNS])
            ->map(fn (Order $order): array => [
                'id' => $order->id,
                'number' => $order->order_number,
                'customer' => $order->user?->name ?: ($order->shipping_address['recipient_name'] ?? null),
                'placedAt' => $order->created_at?->toISOString(),
                'status' => $order->customerStatusLabel(),
                'paymentStatus' => PaymentStatus::labels()[$order->payment_status] ?? null,
                'total' => $order->total_amount,
                'currency' => $order->currency_code,
                'tax' => $order->taxDetails(),
            ])
            ->all();
    }
}
