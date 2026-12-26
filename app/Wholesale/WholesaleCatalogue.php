<?php

namespace App\Wholesale;

use App\Catalogue\FoodInformation;
use App\Models\WholesaleVariant;
use App\Support\StorefrontLocale;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Str;

final class WholesaleCatalogue
{
    /** @return Builder<WholesaleVariant> */
    public static function query(): Builder
    {
        return WholesaleVariant::query()->where('is_active', true)
            ->whereHas('product', fn (Builder $query) => $query->where('is_active', true))
            ->with('product.attachments');
    }

    /** @return list<array{id: string, title: string, products: list<array<string, mixed>>}> */
    public static function groups(): array
    {
        return self::query()->orderBy('id')->get()
            ->groupBy(fn (WholesaleVariant $variant) => Str::lower($variant->product->category))
            ->map(fn ($products, string $category) => [
                'id' => 'wholesale-'.substr(hash('sha256', $category), 0, 16),
                'title' => StorefrontLocale::text(($products->first(fn (WholesaleVariant $variant) => filled($variant->product->category_ar)) ?? $products->first())->product, 'category', 'Other products'),
                'products' => $products->map(fn (WholesaleVariant $variant) => [
                    ...self::item($variant),
                    'images' => array_map(get_file_asset(...), $variant->product->galleryPaths($variant->id)),
                    'description' => StorefrontLocale::text($variant->product, 'description'),
                    'foodInformation' => (object) FoodInformation::display($variant->product->food_information ?? [], localized: true),
                ])->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)->values()->all(),
            ])->sortBy('title', SORT_NATURAL | SORT_FLAG_CASE)->values()->all();
    }

    /** @return array{productId: int, sku: string, name: string, pack: string, cartonSize: int, weight: string, brand: string, category: string, image: string} */
    public static function item(WholesaleVariant $variant): array
    {
        $product = $variant->product;

        return [
            'productId' => $product->id,
            'sku' => $variant->sku,
            'name' => StorefrontLocale::text($product, 'name', ''),
            'cartonSize' => $variant->carton_size,
            ...self::carton($variant->carton_size, $variant->net_weight_grams, $variant->unit),
            'brand' => StorefrontLocale::text($product, 'brand', ''),
            'category' => StorefrontLocale::text($product, 'category', ''),
            'image' => get_file_asset($product->galleryPaths($variant->id)[0] ?? null),
        ];
    }

    /** @return array{pack: string, weight: string} */
    public static function carton(?int $size, ?int $grams, ?string $unit): array
    {
        if ($size <= 0) {
            return ['pack' => '', 'weight' => ''];
        }
        if ($grams > 0) {
            return ['pack' => $size.' × '.self::weight($grams), 'weight' => self::weight($grams * $size)];
        }

        $unit = $unit === WholesaleVariant::PIECE ? 'piece' : 'pack';

        return ['pack' => $size.' '.$unit.($size === 1 ? '' : 's'), 'weight' => ''];
    }

    private static function weight(int $grams): string
    {
        return $grams >= 1000 ? ($grams / 1000).' kg' : $grams.' g';
    }
}
