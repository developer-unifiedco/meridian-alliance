<?php

namespace App\Wholesale;

use App\Catalogue\FoodInformation;
use App\Homepage\Catalogue;
use App\Models\ProductVariant;
use App\Models\WholesaleProduct;
use App\Models\WholesaleVariant;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class WholesaleCatalogueImport
{
    /** @param list<string>|null $skus */
    public static function fromRetail(?array $skus = null, bool $legacy = false): void
    {
        $foodFields = array_keys(FoodInformation::rules());
        ProductVariant::query()
            ->where('wholesale_enabled', true)->where('carton_size', '>', 0)
            ->whereHas('product')
            ->when($skus !== null, fn ($query) => $query->whereIn('sku', $skus))
            ->with(['product.brand', 'product.category.parent'])
            ->addSelect(['photo' => Catalogue::variantPhotoPath()])
            ->eachById(function (ProductVariant $variant) use ($foodFields, $legacy): void {
                $product = $variant->product;
                $category = $product->category;
                $group = $category?->parent ?? $category;
                $name = self::name($product->name, $variant->name);
                $nameAr = $product->name_ar || $variant->name_ar
                    ? self::name($product->name_ar ?: $product->name, $variant->name_ar ?: $variant->name)
                    : null;

                $attributes = [
                    'name' => $name,
                    'name_ar' => $nameAr,
                    'brand' => Str::limit($product->brand?->name ?? '', 120, ''),
                    'brand_ar' => Str::limit($product->brand?->name_ar ?? '', 120, '') ?: null,
                    'category' => Str::limit($group?->name ?? 'Other products', 120, ''),
                    'category_ar' => Str::limit($group?->name_ar ?? '', 120, '') ?: null,
                    'description' => $product->description,
                    'description_ar' => $product->description_ar,
                    'image' => $variant->getAttribute('photo'),
                    'is_active' => $variant->is_active,
                    'food_information' => array_filter($product->only($foodFields), fn ($value) => filled($value)),
                ];
                $carton = [
                    'sku' => $variant->sku,
                    'carton_size' => $variant->carton_size,
                    'unit' => $variant->retail_unit === ProductVariant::PIECE ? WholesaleVariant::PIECE : WholesaleVariant::PACK,
                    'net_weight_grams' => $variant->net_weight_grams,
                ];

                if ($legacy) {
                    DB::table('wholesale_products')->insertOrIgnore([
                        ...$attributes,
                        ...$carton,
                        'food_information' => json_encode($attributes['food_information'], JSON_THROW_ON_ERROR),
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                } elseif (! WholesaleVariant::query()->where('sku', $variant->sku)->exists()) {
                    DB::transaction(function () use ($attributes, $carton): void {
                        WholesaleProduct::create($attributes)->variants()->create($carton);
                    });
                }
            });
    }

    private static function name(string $product, ?string $variant): string
    {
        $name = filled($variant) && $product !== $variant ? "{$product} · {$variant}" : $product;

        return Str::limit($name, 255, '');
    }
}
