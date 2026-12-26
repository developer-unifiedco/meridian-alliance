<?php

namespace App\Http\Controllers\Admin;

use App\Constants\OrderStatus;
use App\Http\Controllers\Controller;
use App\Support\AdminWarehouse;
use App\Support\DeliveryCountries;
use App\Support\ReportWorkbook;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

final class StorefrontReportController extends Controller
{
    public function index(Request $request): Response
    {
        return Inertia::render('admin/storefront-report', $this->report($request));
    }

    public function export(Request $request): BinaryFileResponse
    {
        $report = $this->report($request);
        $rows = [
            ['Meridian storefront report'],
            ['Period (UTC)', $report['filters']['from'].' to '.$report['filters']['to']],
            ['Country', 'Anonymous visitors', 'Registrations', 'Abandoned carts', 'Orders', 'Product views', 'Searches'],
        ];
        foreach ($report['rows'] as $row) {
            $rows[] = [$row['country'], $row['visitors'], $row['registrations'], $row['abandoned'], $row['orders'], $row['views'], $row['searches']];
        }
        $path = ReportWorkbook::write($rows);
        try {
            DB::table('storefront_report_exports')->insert([
                'admin_id' => $request->user('admin')->id,
                'country_code' => $report['country']['code'],
                'from_date' => $report['filters']['from'],
                'to_date' => $report['filters']['to'],
                'exported_at' => now(),
            ]);
        } catch (\Throwable $error) {
            unlink($path);
            throw $error;
        }

        return response()->download($path, 'meridian-country-report.xlsx', [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'private, no-store',
        ])->deleteFileAfterSend();
    }

    private function report(Request $request): array
    {
        abort_unless($request->user('admin')?->is_active, 403);
        $filters = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
        ]);
        $from = Carbon::parse($filters['from'] ?? now()->subDays(29)->toDateString(), 'UTC')->startOfDay();
        $to = Carbon::parse($filters['to'] ?? now()->toDateString(), 'UTC')->endOfDay();
        if ($from > $to || $from->diffInDays($to) >= 366) {
            throw ValidationException::withMessages(['from' => 'Choose a date range of 366 days or fewer.']);
        }
        $country = AdminWarehouse::fromRequest($request)->market();
        $code = $country->code;
        $period = [$from, $to];
        $activity = DB::table('storefront_activity')->whereBetween('recorded_at', $period)
            ->where('country_code', $code)
            ->selectRaw('event, count(*) AS events, count(distinct visitor) AS visitors')
            ->groupBy('event')->get()->keyBy('event');
        $users = DB::table('users')->whereBetween('created_at', $period)->where('registration_country', $code)->count();
        $carts = DB::table('storefront_cart_activity')->whereBetween('updated_at', $period)
            ->where('updated_at', '<=', now()->subDay())->where('quantity', '>', 0)
            ->where('country_code', $code)->count();
        $orders = DB::table('orders')->join('warehouses', 'orders.warehouse_id', '=', 'warehouses.id')
            ->whereBetween('orders.created_at', $period)->where('orders.status', '!=', OrderStatus::AWAITING_PAYMENT)
            ->where('warehouses.country_code', $code)->count();

        return [
            'filters' => ['from' => $from->toDateString(), 'to' => $to->toDateString()],
            'country' => $country->shoppingOption(),
            'rows' => [[
                'country' => DeliveryCountries::name($code),
                'visitors' => (int) ($activity->get('visit')->visitors ?? 0),
                'registrations' => $users,
                'abandoned' => $carts,
                'orders' => $orders,
                'views' => (int) ($activity->get('view')->events ?? 0),
                'searches' => (int) ($activity->get('search')->events ?? 0),
            ]],
        ];
    }
}
