<?php

namespace App\Support;

use App\Checkout\DeliveryRates;
use App\Constants\AddressType;
use App\Models\Country;
use App\Models\User;
use App\Models\UserAddress;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

final class CustomerDelivery
{
    private const UAE_EMIRATES = ['Abu Dhabi', 'Ajman', 'Dubai', 'Fujairah', 'Ras Al Khaimah', 'Sharjah', 'Umm Al Quwain'];

    private const QATAR_MUNICIPALITIES = [
        'Al Dhaayen', 'Al Khor', 'Al Rayyan', 'Al Shamal', 'Al Shihaniya', 'Al Wakrah', 'Doha', 'Umm Salal',
    ];

    private const ADDRESS_FIELDS = [
        'phone', 'country_code', 'delivery_area_key', 'city', 'state', 'address_line',
        'zone_number', 'street_number', 'building_number', 'unit', 'landmark', 'pincode',
    ];

    public static function formData(?User $customer, ?string $shoppingCountry, ?string $checkoutCountry = null): array
    {
        $address = $customer?->preferredDeliveryAddress();
        $country = $checkoutCountry ?? $address?->country_code ?? $customer?->profile_country ?? $shoppingCountry;
        $savedAddress = $address?->country_code === $country ? $address : null;

        return [
            'countries' => self::countries(),
            'initialCountry' => $country,
            'address' => $savedAddress?->only([
                ...array_keys(DeliveryAddressData::rules((string) $country)),
                'delivery_area_key',
            ]) ?? [],
            'phone' => $customer?->phone ?? $address?->phone,
            'area' => $savedAddress?->area ?? ($customer?->profile_country === $country ? $customer?->profile_area : null),
            'consented' => $customer?->profile_consented_at !== null,
            'marketing' => $customer !== null && CustomerProfile::subscribed($customer),
        ];
    }

    public static function countries(): array
    {
        return Country::query()->where('is_active', true)->with('deliveryAreas')->get()
            ->map(fn (Country $country) => [
                'value' => $country->code,
                'label' => DeliveryCountries::name($country->code),
                'areas' => DeliveryRates::areaOptions($country),
                'emirates' => $country->code === 'AE' ? self::UAE_EMIRATES : [],
                'municipalities' => $country->code === DeliveryCountries::QATAR ? self::QATAR_MUNICIPALITIES : [],
                ...CustomerPhone::mobilePlan($country->code),
            ])->sortBy('label', SORT_NATURAL | SORT_FLAG_CASE)->values()->all();
    }

    public static function country(array $input): ?Country
    {
        $code = $input['country_code'] ?? null;

        return is_string($code) && preg_match('/\A[A-Z]{2}\z/', $code)
            ? Country::query()->where('is_active', true)->with('deliveryAreas')->find($code)
            : null;
    }

    public static function rules(?Country $country, array $input, ?User $owner): array
    {
        $rules = self::addressRules($country, $input);
        $rules['phone'] = ['bail', ...$rules['phone'], CustomerPhone::unique($owner)];

        return [
            ...$rules,
            'profile_consent' => ['accepted'],
            'marketing_opt_in' => ['sometimes', 'boolean'],
        ];
    }

    public static function addressRules(?Country $country, array $input, bool $editing = false): array
    {
        $code = $country?->code ?? '';
        $qatar = $code === DeliveryCountries::QATAR;
        $areas = $country ? DeliveryRates::areaOptions($country) : [];
        $areaKey = $input['delivery_area_key'] ?? null;
        $needsArea = ! $qatar && ($areas === [] ? $code === 'AE' : $areaKey === DeliveryRates::STANDARD);
        $rules = DeliveryAddressData::rules($code);
        if (! $editing) {
            unset($rules['recipient_name'], $rules['address_type']);
        }

        if ($qatar) {
            $rules['address_line'] = ['exclude'];
            $rules['state'] = ['exclude'];
        } else {
            foreach (['zone_number', 'street_number', 'building_number'] as $field) {
                $rules[$field] = ['exclude'];
            }
        }
        if ($code === 'AE') {
            $rules['city'][] = Rule::in(self::UAE_EMIRATES);
            $rules['state'] = ['exclude'];
            $rules['pincode'] = ['exclude'];
        }

        return [
            ...$rules,
            'country_code' => ['required', 'string', Rule::in($country ? [$country->code] : [])],
            'delivery_area_key' => $areas ? ['required', 'string', Rule::in(array_column($areas, 'value'))] : ['exclude'],
            'area' => [$needsArea ? 'required' : 'nullable', 'string', 'max:120'],
        ];
    }

    public static function save(User $customer, Country $country, array $validated): void
    {
        $address = self::saveAddress($customer, $country, $validated);
        $customer->forceFill([
            'phone' => $validated['phone'],
            'profile_country' => $country->code,
            'profile_area' => $address->area ?? ($country->code === DeliveryCountries::QATAR
                ? 'Zone '.$validated['zone_number']
                : $validated['city']),
            'profile_consented_at' => $customer->profile_consented_at ?? now(),
        ]);
        if (array_key_exists('marketing_opt_in', $validated)) {
            CustomerProfile::applyMarketingChoice($customer, (bool) $validated['marketing_opt_in']);
        }
        $customer->save();
    }

    public static function savedAddressRules(?Country $country, array $input, bool $editing): array
    {
        $rules = self::addressRules($country, $input, editing: true);
        $rules['phone'] = ['bail', 'required', 'string', 'max:32', CustomerPhone::validProfileNumber()];
        if ($country?->code === DeliveryCountries::QATAR) {
            $rules['city'][] = Rule::in(self::QATAR_MUNICIPALITIES);
        }
        if (! $editing) {
            array_unshift($rules['recipient_name'], 'sometimes');
            array_unshift($rules['address_type'], 'sometimes');
        }

        return $rules;
    }

    public static function saveAddress(User $customer, Country $country, array $validated): UserAddress
    {
        $values = [
            ...self::addressValues($country, $validated),
            'address_type' => array_search($validated['address_type'] ?? '', AddressType::labels(), true) ?: AddressType::HOME,
            'recipient_name' => $validated['recipient_name'] ?? mb_substr($customer->name, 0, 150),
        ];

        return $customer->addresses()->updateOrCreate(
            Arr::except($values, ['recipient_name', 'phone', 'landmark']),
            Arr::only($values, ['recipient_name', 'phone', 'landmark']),
        );
    }

    public static function updateAddress(UserAddress $address, Country $country, array $validated): void
    {
        $sameCountry = ($address->country_code ?? DeliveryCountries::QATAR) === $country->code;
        $address->update([
            ...array_fill_keys(self::ADDRESS_FIELDS, null),
            ...($sameCountry ? [] : array_fill_keys(['flat', 'house_number', 'apartment', 'sector_or_village'], null)),
            ...self::addressValues($country, $validated),
            'recipient_name' => $validated['recipient_name'],
            'address_type' => array_search($validated['address_type'], AddressType::labels(), true),
        ]);
    }

    private static function addressValues(Country $country, array $validated): array
    {
        $region = $country->deliveryAreas->firstWhere('match_key', $validated['delivery_area_key'] ?? null);

        return [
            ...Arr::only($validated, self::ADDRESS_FIELDS),
            'area' => $region?->name ?? ($validated['area'] ?? null),
        ];
    }

    public static function needsAddress(User $customer): bool
    {
        if (! $customer->profile_consented_at || blank($customer->phone)) {
            return true;
        }

        return ! $customer->addresses()->get()->contains(function ($address) {
            $country = (string) $address->country_code;

            return Validator::make([
                ...$address->only(array_keys(DeliveryAddressData::rules($country))),
                'address_type' => AddressType::label($address->address_type),
            ], DeliveryAddressData::rules($country))->passes();
        });
    }
}
