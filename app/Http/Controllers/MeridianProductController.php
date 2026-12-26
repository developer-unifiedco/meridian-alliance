<?php

namespace App\Http\Controllers;

use App\Models\ProductVariant;
use App\Support\ShoppingCountry;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class MeridianProductController
{
    public function __invoke(Request $request, string $sku): Response
    {
        $groups = json_decode(file_get_contents(resource_path('commerce/frontend/src/catalogue.json')), true, flags: JSON_THROW_ON_ERROR);
        $product = collect($groups)->pluck('products')->collapse()->firstWhere('sku', $sku);
        $country = ShoppingCountry::fromRequest($request)->current?->code;
        $variant = ProductVariant::query()->where('sku', $sku)
            ->pricedIn($country)
            ->whereHas('product', fn ($query) => $query->listedIn($country))
            ->first(['id', 'product_id']);

        if ($variant) {
            return redirect()->route('products.show', ['id' => $variant->product_id, 'variant' => $variant->id])
                ->header('Cache-Control', 'private, no-store');
        }

        $published = ProductVariant::query()->where('sku', $sku)->where('is_active', true)
            ->whereHas('product', fn ($products) => $products->where('is_active', true))->exists();
        abort_unless($published || ($product && ! ProductVariant::query()->where('sku', $sku)->exists()), 404);

        return (new MeridianHomepageController)($request);
    }
}
