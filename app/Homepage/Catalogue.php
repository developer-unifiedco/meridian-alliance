<?php

namespace App\Homepage;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Product;
use App\Models\ProductAttachment;
use App\Models\ProductVariant;
use App\Support\ShoppingCountry;
use App\Support\StorefrontLocale;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Schema;

/**
 * @phpstan-type CatalogueCard array{value: string, href: string, label: string, detail: ?string, image: string, price: ?float}
 * @phpstan-type ProductOptions array{category: string, size: string, variants: list<array{id: int, name: string, price: float}>}
 */
class Catalogue
{
    public const DIRECTORIES = ['collections', 'categories', 'brands'];

    public const SOURCES = ['products', ...self::DIRECTORIES];

    /** @return ($source is 'products' ? Builder<Product> : Builder) */
    public static function query(string $source, bool $activeOnly = true, ?ShoppingCountry $market = null, bool $listedOnly = true): Builder
    {
        $model = match ($source) {
            'products' => Product::class,
            'collections' => Collection::class,
            'categories' => Category::class,
            'brands' => Brand::class,
        };
        $query = $model::query();
        if ($activeOnly) {
            $query->where($source.'.is_active', true);
        }
        $country = $market?->current?->code;
        if ($source === 'products' && $market && $listedOnly) {
            $query->listedIn($country);
        }
        $photos = ProductAttachment::query()->select('product_attachments.path')->forProductImageMode()
            ->where(fn ($q) => $q->whereNull('product_attachments.product_variant_id')
                ->orWhereHas('variant', fn ($v) => $market ? $v->pricedIn($country) : $v->where('is_active', true)))
            ->orderByDesc('product_attachments.is_primary')->orderBy('product_attachments.sort_order')->orderBy('product_attachments.id');
        if ($source === 'products') {
            return $query->addSelect([
                'photo' => $photos->whereColumn('product_id', 'products.id')->limit(1),
            ])->with([
                'brand:id,name,name_ar,description,description_ar',
                'category:id,name,name_ar,parent_id',
                'variants' => fn ($variants) => $variants->select('id', 'product_id', 'sku', 'barcode', 'name', 'name_ar', 'price', 'compare_at_price', 'retail_unit', 'units_per_pack', 'unit_weight_grams', 'net_weight_grams')
                    ->addSelect(['photo' => self::variantPhotoPath()])
                    ->where('is_active', true)->when($market, fn ($query) => $query->pricedIn($country)->loadMarketPrice($country))
                    ->orderByDesc('is_default')->orderBy('sort_order')->orderBy('id'),
            ]);
        }
        $photos->join('products', 'products.id', '=', 'product_attachments.product_id')
            ->where('products.is_active', true);
        if ($market) {
            $photos->whereIn('products.id', Product::query()->listedIn($country)->select('products.id'));
        }
        if ($source === 'categories') {
            $photos->join('categories as child', 'child.id', '=', 'products.category_id')
                ->where(fn ($q) => $q->whereColumn('child.id', 'categories.id')->orWhereColumn('child.parent_id', 'categories.id'));
        } elseif ($source === 'brands') {
            $photos->whereColumn('products.brand_id', 'brands.id');
        } else {
            if (Schema::hasTable('collection_brands')) {
                $memberPhoto = (clone $photos)->join('brands', 'brands.id', '=', 'products.brand_id')->where('brands.is_active', true)
                    ->join('collection_brands as cb', 'cb.brand_id', '=', 'brands.id')->whereColumn('cb.collection_id', 'collections.id')->limit(1);
                $query->addSelect(['member_photo' => $memberPhoto, 'brand_photo' => Brand::query()->select('brands.logo')
                    ->join('collection_brands as cb', 'cb.brand_id', '=', 'brands.id')
                    ->whereColumn('cb.collection_id', 'collections.id')->where('brands.is_active', true)->whereNotNull('brands.logo')
                    ->orderBy('cb.sort_order')->limit(1)]);
            }
            $photos->join('collection_products as members', 'members.product_id', '=', 'products.id')->whereColumn('members.collection_id', 'collections.id');
        }

        return $query->addSelect(['photo' => $photos->limit(1)]);
    }

    /** @return Builder<ProductAttachment> */
    public static function variantPhotoPath(): Builder
    {
        return ProductAttachment::query()->select('path')
            ->forProductImageMode()
            ->whereColumn('product_id', 'product_variants.product_id')
            ->where(fn ($photos) => $photos->whereColumn('product_variant_id', 'product_variants.id')
                ->orWhereNull('product_variant_id'))
            ->orderByRaw('case when product_variant_id is null then 1 else 0 end')
            ->orderByDesc('is_primary')->orderBy('sort_order')->orderBy('id')->limit(1);
    }

    /** @return array{href: string, brand: string, image: string, ...} */
    public static function shoppingProduct(Product $product): array
    {
        $card = self::card('products', $product);
        $category = $product->category;

        return [
            'id' => 'catalogue:'.$product->id,
            'skus' => $product->variants->pluck('sku')->filter()->values()->all(),
            'href' => $card['href'],
            'name' => StorefrontLocale::text($product, 'name'),
            'brand' => StorefrontLocale::text($product->brand, 'name', ''),
            'brandId' => (string) $product->brand_id,
            'category' => StorefrontLocale::text($category?->parent ?? $category, 'name', ''),
            'subcategory' => $category?->parent_id ? StorefrontLocale::text($category, 'name', '') : '',
            'categoryIds' => array_map('strval', array_values(array_filter([$product->category_id, $category?->parent_id]))),
            'size' => $card['size'],
            'price' => $card['price'],
            'currency' => $card['currency'],
            'variants' => $card['variants'],
            'image' => $card['image'],
            'badge' => StorefrontLocale::text($product, 'badge'),
        ];
    }

    /** @return ($source is 'products' ? CatalogueCard&ProductOptions : CatalogueCard) */
    public static function card(string $source, Model $record): array
    {
        $path = $record->image ?? self::fallbackImage($record);
        $variants = $source === 'products' ? $record->variants : null;
        $default = $variants?->first();
        $defaultPrice = $default?->cataloguePrice();
        if ($source === 'products' && $record->image_mode === Product::IMAGES_BY_VARIANT) {
            $path = $default?->photo ?? $path;
        }

        return [
            'value' => (string) $record->id,
            ...($source === 'products' ? [
                'category' => StorefrontLocale::text($record->category, 'name', ''),
                'size' => StorefrontLocale::text($default, 'name', ''),
                'variants' => $variants->map(fn ($variant) => [
                    'id' => $variant->id,
                    'sku' => $variant->sku,
                    'name' => StorefrontLocale::text($variant, 'name'),
                    ...self::retailPack($variant),
                    ...($variant->getAttribute('available_quantity') === null ? [] : ['available' => $variant->available_quantity > 0]),
                    ...$variant->cataloguePrice(),
                ])->all(),
                'currency' => $defaultPrice['currency'] ?? null,
                'compareAt' => $defaultPrice['compareAt'] ?? null,
            ] : []),
            'label' => StorefrontLocale::text($record, 'name', ''),
            'detail' => $source === 'products' ? StorefrontLocale::text($record->brand, 'name') : StorefrontLocale::text($record, 'description', ''),
            'image' => get_file_asset($path),
            'href' => $source === 'products'
                ? route('products.show', ['id' => $record->id], false)
                : route('discover', ['source' => $source, 'id' => $record->id], false),
            'price' => $defaultPrice['price'] ?? null,
        ];
    }

    public static function fallbackImage(Model $record): ?string
    {
        return $record->logo ?? $record->photo ?? $record->brand_photo ?? $record->member_photo;
    }

    public static function retailPack(ProductVariant $variant): array
    {
        return [
            'retailUnit' => $variant->retail_unit,
            'unitsPerPack' => $variant->units_per_pack,
            'unitWeightGrams' => $variant->unit_weight_grams,
            'netWeightGrams' => $variant->net_weight_grams,
        ];
    }

    public static function records(array $sections, ?ShoppingCountry $market = null): array
    {
        $records = [];
        foreach (self::SOURCES as $source) {
            $ids = collect($sections)->where('source', $source)->pluck('items')->collapse()->pluck('record')->filter()->unique();
            if ($ids->isNotEmpty()) {
                foreach (self::query($source, market: $market)->whereKey($ids->values())->get() as $record) {
                    $records[$source.':'.$record->id] = self::card($source, $record);
                }
            }
        }

        return $records;
    }
}
