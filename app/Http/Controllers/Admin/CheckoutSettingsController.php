<?php

namespace App\Http\Controllers\Admin;

use App\Checkout\PaymentOptions;
use App\Constants\PaymentGateway;
use App\Http\Controllers\Controller;
use App\Models\Country;
use App\Models\DiscountCode;
use App\Support\AdminWarehouse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class CheckoutSettingsController extends Controller
{
    public function edit(Request $request, PaymentOptions $payments): Response
    {
        abort_unless($request->user('admin')?->is_active, 403);

        $country = AdminWarehouse::fromRequest($request)->market();
        $gateway = $payments->onlineGateway($country);

        return Inertia::render('admin/checkout-settings', [
            'country' => $country->shoppingOption(),
            'configured' => $gateway !== null,
            'provider' => $gateway === null ? null : PaymentGateway::label($gateway),
            'sandbox' => $gateway !== null && $payments->onlineSandbox($gateway),
            'settings' => $country->only('online_payment_enabled', 'cash_on_delivery_enabled'),
        ]);
    }

    public function update(Request $request, Country $country): RedirectResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);
        $country = AdminWarehouse::fromRequest($request)->market($country);

        $data = $request->validate([
            'online_payment_enabled' => ['required', 'boolean'],
            'cash_on_delivery_enabled' => ['required', 'boolean'],
            'discounts' => ['sometimes', 'array', 'list', 'max:100'],
            'discounts.*' => ['required', 'array:code,type,value,minimum_subtotal,is_active'],
            'discounts.*.code' => ['required', 'string', 'max:32', 'regex:/\A[A-Z0-9][A-Z0-9_-]*\z/iD', 'distinct:ignore_case'],
            'discounts.*.type' => ['required', Rule::in([DiscountCode::PERCENT, DiscountCode::FIXED])],
            'discounts.*.value' => ['required', 'numeric', 'decimal:0,2', 'between:0.01,9999999.99'],
            'discounts.*.minimum_subtotal' => ['nullable', 'numeric', 'decimal:0,2', 'between:0,9999999.99'],
            'discounts.*.is_active' => ['required', 'boolean'],
        ]);

        foreach ($data['discounts'] ?? [] as $index => $discount) {
            $data['discounts'][$index]['code'] = strtoupper($discount['code']);
            if ($discount['type'] === DiscountCode::PERCENT && (float) $discount['value'] > 100) {
                throw ValidationException::withMessages(["discounts.{$index}.value" => 'Enter a discount between 0.01% and 100%.']);
            }
        }

        DB::transaction(function () use ($country, $data): void {
            $current = Country::query()->lockForUpdate()->findOrFail($country->code);
            $current->update([
                'online_payment_enabled' => $data['online_payment_enabled'],
                'cash_on_delivery_enabled' => $data['cash_on_delivery_enabled'],
            ]);
            if (! array_key_exists('discounts', $data)) {
                return;
            }
            $current->discountCodes()->whereNotIn('code', array_column($data['discounts'], 'code'))->delete();
            foreach ($data['discounts'] as $discount) {
                $current->discountCodes()->updateOrCreate(['code' => $discount['code']], $discount);
            }
        }, attempts: 3);

        return to_route('admin.checkout-settings.edit', status: 303)->with('success', 'Checkout settings saved.');
    }
}
