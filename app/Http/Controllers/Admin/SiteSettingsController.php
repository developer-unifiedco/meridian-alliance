<?php

namespace App\Http\Controllers\Admin;

use App\Checkout\DeliveryRates;
use App\Http\Controllers\Controller;
use App\Models\Country;
use App\Support\AdminWarehouse;
use App\Support\DeliveryCountries;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class SiteSettingsController extends Controller
{
    private const array MONEY = ['numeric', 'min:0', 'max:9999999.99', 'decimal:0,2'];

    private const array FIELDS = [
        'delivery_fee', 'free_delivery_threshold',
        'delivery_min_days', 'delivery_max_days',
    ];

    public function edit(Request $request): Response
    {
        abort_unless($request->user('admin')?->is_active, 403);

        $country = AdminWarehouse::fromRequest($request)->market();
        $areas = $country->deliveryAreas()->orderBy('id')->get(['match_key', 'name', 'name_ar', 'fee']);

        return Inertia::render('admin/delivery-settings', [
            'country' => [
                ...$country->shoppingOption(),
                'active' => $country->is_active,
                'enabled' => $country->delivery_enabled,
                'hasRate' => $country->delivery_fee !== null || $areas->isNotEmpty(),
            ],
            'settings' => [
                ...$country->only([...self::FIELDS, 'delivery_enabled']),
                'areas' => $areas,
            ],
        ]);
    }

    public function updateStatus(Request $request, Country $country): RedirectResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);
        $country = AdminWarehouse::fromRequest($request)->market($country);

        $data = $request->validate(['delivery_enabled' => ['required', 'boolean']]);
        $country->update($data);

        return to_route('admin.delivery-settings.edit', status: 303);
    }

    public function update(Request $request, Country $country): RedirectResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);
        $country = AdminWarehouse::fromRequest($request)->market($country);

        $qatar = $country->code === DeliveryCountries::QATAR;
        $data = $request->validate([
            'delivery_enabled' => ['sometimes', 'required', 'boolean'],
            'coverage' => ['sometimes', 'required', Rule::in(['whole', 'areas'])],
            'delivery_fee' => ['present', 'required_if:coverage,whole', 'nullable', ...self::MONEY],
            'free_delivery_enabled' => ['sometimes', 'required', 'boolean'],
            'free_delivery_threshold' => ['present', 'required_if:free_delivery_enabled,true', 'nullable', ...self::MONEY],
            'delivery_min_days' => ['present', 'nullable', 'required_with:delivery_max_days', 'integer', 'between:0,365'],
            'delivery_max_days' => ['present', 'nullable', 'required_with:delivery_min_days', 'integer', 'between:0,365', 'gte:delivery_min_days'],
            'areas' => ['present', 'array', 'list', 'max:250'],
            'areas.*' => ['required', 'array:match_key,name,name_ar,fee'],
            'areas.*.match_key' => $qatar ? ['required', 'regex:/\A(?=.*[1-9])[0-9]{1,10}\z/D'] : ['nullable', 'string', 'max:120'],
            'areas.*.name' => ['required', 'string', 'max:120'],
            'areas.*.name_ar' => ['nullable', 'string', 'max:120'],
            'areas.*.fee' => ['required', ...self::MONEY],
        ], [
            'delivery_fee.required_if' => 'Enter a standard rate for whole-country delivery.',
            'free_delivery_threshold.required_if' => 'Enter the order subtotal for free delivery.',
            'delivery_max_days.gte' => 'The latest day must be the same as or after the earliest day.',
            'areas.*.match_key.regex' => 'Enter a Qatar zone number.',
        ]);

        if (($data['coverage'] ?? null) === 'areas') {
            $data['delivery_fee'] = null;
        }

        if (array_key_exists('free_delivery_enabled', $data) && ! $data['free_delivery_enabled']) {
            $data['free_delivery_threshold'] = null;
        }

        if (($data['delivery_enabled'] ?? false) && $data['delivery_fee'] === null && $data['areas'] === []) {
            throw ValidationException::withMessages(['delivery_fee' => 'Enter a standard rate or add a delivery area to enable checkout.']);
        }

        $rates = [];
        foreach ($data['areas'] as $index => $entry) {
            $key = DeliveryRates::areaKey($country->code, $qatar ? $entry['match_key'] : $entry['name']);
            if ($key === DeliveryRates::STANDARD || isset($rates[$key])) {
                $field = $qatar ? 'match_key' : 'name';
                throw ValidationException::withMessages(["areas.{$index}.{$field}" => $qatar ? 'Enter a different zone number.' : 'Enter a different area name.']);
            }
            $rates[$key] = Arr::only($entry, ['name', 'name_ar', 'fee']) + ['match_key' => $key];
        }

        DB::transaction(function () use ($country, $data, $rates): void {
            $country = Country::query()->lockForUpdate()->findOrFail($country->code);
            $country->update(Arr::only($data, [...self::FIELDS, 'delivery_enabled']));
            $country->deliveryAreas()->whereNotIn('match_key', array_map('strval', array_keys($rates)))->delete();
            foreach ($rates as $key => $rate) {
                $country->deliveryAreas()->updateOrCreate(['match_key' => (string) $key], $rate);
            }
        }, attempts: 3);

        return to_route('admin.delivery-settings.edit', status: 303)->with('success', 'Delivery settings saved.');
    }

    public function updateLegacy(Request $request): RedirectResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);

        $data = $request->validate([
            'delivery_fee' => ['required', ...self::MONEY],
            'free_delivery_threshold' => ['present', 'nullable', ...self::MONEY],
            'delivery_min_days' => ['sometimes', 'nullable', 'required_with:delivery_max_days', 'integer', 'between:0,365'],
            'delivery_max_days' => ['sometimes', 'nullable', 'required_with:delivery_min_days', 'integer', 'between:0,365', 'gte:delivery_min_days'],
        ]);

        AdminWarehouse::fromRequest($request)->market()->update($data);

        return to_route('admin.delivery-settings.edit', status: 303);
    }
}
