<?php

namespace App\Inventory;

use App\Models\Country;
use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

final class RetailAvailability
{
    /** @param Collection<int, Product> $products */
    public static function loadForCards(Collection $products, ?Country $country): void
    {
        $variants = $products->flatMap(fn (Product $product) => $product->variants);
        if (! $country || $variants->isEmpty()) {
            return;
        }

        $quantities = self::query($country)->whereKey($variants->pluck('id')->all())
            ->pluck('available_quantity', 'product_variants.id');
        $variants->each(fn (ProductVariant $variant) => $variant->setAttribute('available_quantity', max(0, (int) $quantities->get($variant->id, 0))));
    }

    /** @return Builder<ProductVariant> */
    public static function query(Country $country, ?int $ownReservation = null): Builder
    {
        $variants = ProductVariant::query()->useWritePdo()
            ->select('product_variants.*')
            ->selectRaw(StockLevels::AVAILABLE.' AS available_quantity')
            ->pricedIn($country->code)->loadMarketPrice($country->code)
            ->whereHas('product', fn ($product) => $product->listedIn($country->code));
        StockLevels::joinAvailability($variants, $country->warehouse, $ownReservation);

        return $variants;
    }
}
