<?php

namespace Database\Seeders;

use App\Catalogue\FoodInformation;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\WholesaleProduct;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class MeridianCatalogueCopySeeder extends Seeder
{
    public function run(): void
    {
        $copy = File::json(resource_path('commerce/data/meridian-catalogue-copy.json'));

        DB::transaction(function () use ($copy): void {
            $this->fillBySlug(Brand::class, $copy['brands']);
            $this->fillBySlug(Category::class, $copy['categories']);
            $this->fillBySlug(Collection::class, $copy['collections']);
            (new MeridianFoodInformationSeeder)->fillArabic();

            $productIds = ProductVariant::query()->whereIn('sku', array_keys($copy['products']))
                ->pluck('product_id', 'sku');
            $products = Product::query()->whereKey($productIds->unique()->values()->all())
                ->with(['brand', 'category.parent'])->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $variants = ProductVariant::query()->whereIn('product_id', $products->modelKeys())
                ->orderBy('id')->lockForUpdate()->get()->groupBy('product_id');
            $variantSkus = $variants->flatten(1)->pluck('sku')->all();
            $wholesaleBySku = WholesaleProduct::query()
                ->withWhereHas('variants', fn ($query) => $query->whereIn('sku', $variantSkus))
                ->orderBy('id')->lockForUpdate()->get()
                ->flatMap(fn (WholesaleProduct $record) => $record->variants->mapWithKeys(
                    fn ($variant) => [$variant->sku => $record],
                ));

            foreach ($copy['products'] as $sku => $fields) {
                $product = $products->get($productIds->get($sku));
                if ($product === null) {
                    continue;
                }

                $product->fill($this->missing($product->getAttributes(), $fields))->saveQuietly();

                foreach ($variants->get($product->id, []) as $variant) {
                    $nameAr = $copy['variants'][$variant->name] ?? null;
                    if (filled($nameAr) && blank($variant->name_ar)) {
                        $variant->updateQuietly(['name_ar' => $nameAr]);
                    }

                    if ($wholesale = $wholesaleBySku->get($variant->sku)) {
                        $this->fillWholesale($wholesale, $variant, $product, $fields);
                    }
                }
            }
        });
    }

    /** @param class-string<Model> $model */
    private function fillBySlug(string $model, array $copy): void
    {
        foreach ($model::query()->whereIn('slug', array_keys($copy))->lockForUpdate()->get() as $record) {
            $record->fill($this->missing($record->getAttributes(), $copy[$record->slug]))->saveQuietly();
        }
    }

    private function fillWholesale(WholesaleProduct $wholesale, ProductVariant $variant, Product $product, array $copy): void
    {
        $brand = $product->brand;
        $category = $product->category?->parent ?? $product->category;
        $fields = [
            'description' => $copy['description'],
            'description_ar' => $copy['description_ar'],
            'brand' => $brand?->name,
            'brand_ar' => $brand?->name_ar,
            'category' => $category?->name,
            'category_ar' => $category?->name_ar,
        ];
        if ($wholesale->name === $product->name && filled($product->name_ar)) {
            $fields += ['name' => $product->name, 'name_ar' => $product->name_ar];
        } elseif ($wholesale->name === "{$product->name} · {$variant->name}" && filled($product->name_ar) && filled($variant->name_ar)) {
            $fields += ['name' => $wholesale->name, 'name_ar' => "{$product->name_ar} · {$variant->name_ar}"];
        }

        $wholesale->fill($this->missing($wholesale->getAttributes(), $fields));

        $food = $wholesale->food_information ?? [];
        $retailFood = $product->only(array_keys(FoodInformation::rules()));
        $updatedFood = array_replace($food, $this->missing($food, $retailFood));
        if ($updatedFood !== $food) {
            $wholesale->food_information = $updatedFood;
        }
        $wholesale->saveQuietly();
    }

    /** Fill empty fields and only attach translations to their matching source. */
    private function missing(array $current, array $copy): array
    {
        $updates = [];
        foreach ($copy as $field => $value) {
            if (blank($value) || filled($current[$field] ?? null)) {
                continue;
            }

            if (str_ends_with($field, '_ar')) {
                $source = $field === 'origin_ar' ? 'origin_country_code' : substr($field, 0, -3);
                $original = $current[$source] ?? null;
                $expected = $copy[$source] ?? null;
                if (blank($expected) || (filled($original) && $original !== $expected)) {
                    continue;
                }
            }

            $updates[$field] = $value;
        }

        return $updates;
    }
}
