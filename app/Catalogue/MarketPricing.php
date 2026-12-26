<?php

namespace App\Catalogue;

use App\Models\Country;
use App\Models\ProductVariant;
use App\Support\CurrencyPrecision;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

final class MarketPricing
{
    public static function countries(): array
    {
        return Country::query()->get(['code', 'currency_code'])
            ->map(fn (Country $country) => $country->shoppingOption())
            ->sortBy('name')->values()->all();
    }

    public static function amountRules(Country $country): array
    {
        $precision = CurrencyPrecision::for($country->currency_code);

        return ['nullable', 'numeric', 'between:0,9999999.999', "decimal:0,{$precision}"];
    }

    /**
     * Lock the submitted countries before locking the product so the currency
     * can be checked against the same country records used to save the prices.
     */
    public static function validateAndLockCountries(array $variants, string $prefix = 'variants.'): void
    {
        $rows = [];
        foreach ($variants as $index => $variant) {
            $path = $prefix === '' ? 'market_prices' : "{$prefix}{$index}.market_prices";
            foreach ($variant['market_prices'] ?? [] as $code => $price) {
                $rows[] = [$path, $code, $price];
            }
        }
        if ($rows === []) {
            return;
        }

        $countries = Country::query()->whereKey(array_unique(array_column($rows, 1)))
            ->orderBy('code')->lockForUpdate()->get()->keyBy('code');
        $errors = [];

        foreach ($rows as [$path, $code, $price]) {
            $country = $countries->get($code);
            if (! $country) {
                $errors[$path] = 'A country on this form is no longer available. Reload the page before saving prices.';

                continue;
            }

            $amount = self::amountRules($country);
            $messages = Validator::make($price, [
                'currency' => ['required', Rule::in([$country->currency_code])],
                'regular_price' => [...$amount, 'required_with:offer_price'],
                'offer_price' => [...$amount, 'lt:regular_price'],
            ], [
                'currency.required' => 'Reload the page before saving prices.',
                'currency.in' => 'The country currency changed. Reload the page before saving prices.',
                'regular_price.required_with' => 'Enter a regular price for this offer.',
                'offer_price.lt' => 'Enter an offer price below the regular price.',
            ])->errors();

            foreach ($messages->keys() as $field) {
                $errors["{$path}.{$code}.{$field}"] = $messages->first($field);
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    public static function savePrice(ProductVariant $variant, string $code, ?string $regular, ?string $offer): void
    {
        if ($regular === null) {
            $variant->marketPrices()->where('country_code', $code)->delete();

            return;
        }

        $variant->marketPrices()->updateOrCreate(['country_code' => $code], [
            'regular_price' => $regular,
            'offer_price' => $offer,
        ]);
    }

    public static function syncVariant(ProductVariant $variant, array $prices): void
    {
        foreach ($prices as $code => $price) {
            self::savePrice($variant, $code, $price['regular_price'] ?? null, $price['offer_price'] ?? null);
        }
    }
}
