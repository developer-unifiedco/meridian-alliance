<?php

namespace App\Catalogue;

use App\Support\DeliveryCountries;
use App\Support\StorefrontLocale;
use Illuminate\Validation\Rule;

final class FoodInformation
{
    private const array TEXT_FIELDS = [
        'flavour' => ['Flavour', 160],
        'ingredients' => ['Ingredients', 8000],
        'allergens' => ['Allergens', 3000],
        'nutrition_facts' => ['Nutrition facts', 8000],
        'shelf_life' => ['Shelf life', 120],
        'storage_instructions' => ['Storage instructions', 3000],
    ];

    public static function rules(): array
    {
        $rules = [
            'origin_country_code' => ['nullable', 'string', Rule::in(DeliveryCountries::codes())],
            'origin_ar' => ['nullable', 'string', 'max:200'],
        ];
        foreach (self::TEXT_FIELDS as $field => [, $limit]) {
            $rules[$field] = $rules[$field.'_ar'] = ['nullable', 'string', "max:{$limit}"];
        }

        return $rules;
    }

    /** @return array<string, string> */
    public static function display(array $fields, bool $localized = false): array
    {
        $arabic = $localized && StorefrontLocale::language() === 'ar';
        $details = [];
        foreach (self::TEXT_FIELDS as $field => [$label]) {
            $details[$label] = $arabic && filled($fields[$field.'_ar'] ?? null)
                ? $fields[$field.'_ar']
                : ($fields[$field] ?? null);
        }
        $origin = $fields['origin_country_code'] ?? null;
        $details['Country of origin'] = $arabic && filled($fields['origin_ar'] ?? null)
            ? $fields['origin_ar']
            : ($origin ? DeliveryCountries::name($origin) : null);

        return array_filter($details, fn (?string $value) => filled($value));
    }
}
