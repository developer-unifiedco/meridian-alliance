<?php

namespace App\Http\Controllers\Admin;

use App\Catalogue\MarketPricing;
use App\Http\Controllers\Controller;
use App\Models\Country;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Support\AdminWarehouse;
use App\Support\CurrencyPrecision;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ProductMarketController extends Controller
{
    public function edit(Request $request, Product $product): Response
    {
        abort_unless($request->user('admin')?->is_active, 403);

        $country = AdminWarehouse::fromRequest($request)->current?->country;
        $code = $country?->code;
        $variants = $code === null ? collect() : $product->variants()->loadMarketPrice($code)->orderBy('sort_order')->orderBy('id')->get();

        return Inertia::render('admin/product-markets', [
            'product' => ['id' => $product->id, 'name' => $product->name, 'active' => $product->is_active],
            'country' => $country ? [...$country->shoppingOption(), 'active' => $country->is_active] : null,
            'active' => $code !== null && (bool) $product->markets()->where('country_code', $code)->value('is_active'),
            'precision' => $country ? CurrencyPrecision::for($country->currency_code) : 2,
            'variants' => $variants->map(function (ProductVariant $variant): array {
                $price = $variant->marketPrices->first();

                return [
                    'id' => $variant->id,
                    'name' => $variant->name,
                    'sku' => $variant->sku,
                    'active' => $variant->is_active,
                    'regularPrice' => $price?->regular_price,
                    'offerPrice' => $price?->offer_price,
                ];
            }),
        ]);
    }

    public function update(Request $request, Product $product, Country $country): RedirectResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);
        $country = AdminWarehouse::fromRequest($request)->market($country);

        $amount = MarketPricing::amountRules($country);
        $data = $request->validate([
            'active' => ['required', 'boolean'],
            'prices' => ['present', 'array', 'list'],
            'prices.*.variantId' => ['required', 'integer', 'distinct', Rule::exists('product_variants', 'id')->where('product_id', $product->id)],
            'prices.*.regularPrice' => [...$amount, 'required_with:prices.*.offerPrice'],
            'prices.*.offerPrice' => [...$amount, 'lt:prices.*.regularPrice'],
        ], [
            'prices.*.offerPrice.lt' => 'Enter an offer price below the regular price.',
            'prices.*.regularPrice.required_with' => 'Enter a regular price for this offer.',
        ], [
            'prices.*.regularPrice' => 'regular price',
            'prices.*.offerPrice' => 'offer price',
        ]);

        DB::transaction(function () use ($product, $country, $data): void {
            $market = Country::query()->lockForUpdate()->findOrFail($country->code);
            if ($market->currency_code !== $country->currency_code) {
                throw ValidationException::withMessages([
                    'prices' => 'The country currency changed. Reload the page before saving prices.',
                ]);
            }

            $current = Product::query()->lockForUpdate()->findOrFail($product->id);
            $variants = $current->variants()->whereKey(array_column($data['prices'], 'variantId'))->get()->keyBy('id');
            $current->markets()->updateOrCreate(['country_code' => $country->code], ['is_active' => $data['active']]);

            foreach ($data['prices'] as $index => $price) {
                $variant = $variants->get($price['variantId']);
                if (! $variant) {
                    throw ValidationException::withMessages(["prices.{$index}.variantId" => 'This SKU was removed. Reload the page to see the latest variants.']);
                }

                MarketPricing::savePrice($variant, $country->code, $price['regularPrice'] ?? null, $price['offerPrice'] ?? null);
            }
        });

        return to_route('admin.products.markets.edit', ['product' => $product], 303)
            ->with('success', 'Country pricing saved.');
    }
}
