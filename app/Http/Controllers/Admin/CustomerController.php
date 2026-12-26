<?php

namespace App\Http\Controllers\Admin;

use App\Constants\AddressType;
use App\Constants\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\User;
use App\Models\UserAddress;
use App\Support\CustomerProfile;
use App\Support\DeliveryCountries;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CustomerController extends Controller
{
    public function index(Request $request): Response
    {
        abort_unless($request->user('admin')?->is_active, 403);
        $search = trim((string) $request->string('search'));

        $customers = User::query()
            ->select(['id', 'name', 'email', 'phone'])
            ->withCount(['orders', 'addresses'])
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($inner) use ($search) {
                    $inner->whereLike('name', "%{$search}%")
                        ->orWhereLike('email', "%{$search}%")
                        ->orWhereLike('phone', "%{$search}%");
                });
            })
            ->latest()
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('admin/customers', [
            'customers' => $customers,
            'filters' => [
                'search' => $search,
            ],
        ]);
    }

    public function show(Request $request, User $customer): Response
    {
        abort_unless($request->user('admin')?->is_active, 403);
        $search = trim((string) $request->string('search'));
        $page = $request->integer('page', 1);

        return Inertia::render('admin/customer-show', [
            'customer' => fn () => [
                ...$customer->only(['id', 'name', 'email', 'phone']),
                'country' => $customer->profile_country ? DeliveryCountries::name($customer->profile_country) : null,
                'area' => $customer->profile_area,
                'marketing' => CustomerProfile::subscribed($customer),
                'created_at' => $customer->created_at?->toISOString(),
            ],
            'customersUrl' => route('admin.customers.index', [
                ...($search !== '' ? ['search' => $search] : []),
                ...($page > 1 ? ['page' => $page] : []),
            ], false),
            'orders' => fn () => $customer->orders()
                ->latest()
                ->orderByDesc('id')
                ->paginate(10, ['id', 'order_number', 'status', 'out_for_delivery_at', 'payment_status', 'total_amount', 'currency_code', 'created_at', ...Order::TAX_COLUMNS], 'orders_page')
                ->withQueryString()
                ->through(fn (Order $order) => [
                    'id' => $order->id,
                    'number' => $order->order_number,
                    'status' => $order->customerStatusLabel(),
                    'paymentStatus' => PaymentStatus::label($order->payment_status),
                    'total' => $order->total_amount,
                    'currency' => $order->currency_code,
                    'tax' => $order->taxDetails(),
                    'createdAt' => $order->created_at?->toISOString(),
                ]),
            'addresses' => fn () => $customer->addresses()
                ->orderByDesc('id')
                ->paginate(6, ['*'], 'addresses_page')
                ->withQueryString()
                ->through(fn (UserAddress $address) => [
                    ...$address->only(['id', ...UserAddress::DISPLAY_FIELDS]),
                    'label' => AddressType::label($address->address_type),
                ]),
        ]);
    }
}
