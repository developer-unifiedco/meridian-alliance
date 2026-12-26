<?php

namespace App\Checkout;

use App\Models\Country;
use App\Support\DeliveryCountries;
use App\Support\StorefrontLocale;
use Illuminate\Support\Str;

final class DeliveryRates
{
    public const string STANDARD = '__standard';

    public static function areaKey(string $country, string $value): string
    {
        return $country === DeliveryCountries::QATAR
            ? ltrim(trim($value), '0')
            : Str::lower(Str::squish($value));
    }

    /** @return list<array{value: string, label: string}> */
    public static function areaOptions(Country $country): array
    {
        if ($country->code === DeliveryCountries::QATAR || $country->deliveryAreas->isEmpty()) {
            return [];
        }

        $options = $country->deliveryAreas->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->map(fn ($area) => ['value' => $area->match_key, 'label' => StorefrontLocale::text($area, 'name')])->values()->all();

        if ($country->delivery_fee !== null) {
            $options[] = ['value' => self::STANDARD, 'label' => 'Other area (standard rate)'];
        }

        return $options;
    }

    /** @return array{fee: int, area: ?string}|null */
    public static function rate(Country $country, array $address): ?array
    {
        if (! $country->canDeliver() || ($address['country_code'] ?? null) !== $country->code) {
            return null;
        }

        if ($country->code === DeliveryCountries::QATAR) {
            $key = self::areaKey($country->code, $address['zone_number'] ?? '');
            if ($key === '') {
                return null;
            }
        } else {
            $key = $address['delivery_area_key'] ?? null;
            if ($key === null && $country->deliveryAreas->isNotEmpty()) {
                return null;
            }
        }

        $area = $key === null ? null : $country->deliveryAreas->firstWhere('match_key', $key);
        if (! $area && $country->code !== DeliveryCountries::QATAR && $key !== null && $key !== self::STANDARD) {
            return null;
        }

        $fee = $area?->fee ?? $country->delivery_fee;

        return $fee === null ? null : ['fee' => (int) round((float) $fee * 1000), 'area' => $area?->name];
    }

    public static function amount(Country $country, int $fee, int $subtotal): int
    {
        return $country->free_delivery_threshold !== null
            && $subtotal >= (int) round((float) $country->free_delivery_threshold * 1000) ? 0 : $fee;
    }
}
