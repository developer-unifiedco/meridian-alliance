<?php

namespace Database\Seeders;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductAttachment;
use App\Models\ProductVariant;
use App\Wholesale\WholesaleCatalogueImport;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class MeridianCatalogueSeeder extends Seeder
{
    use WithoutModelEvents;

    private const array CATEGORIES = [
        'Chocolates' => ['Pralines', 'Snack bars', 'Mini desserts', 'Assorted'],
        'Candies' => ['Milk candies', 'Toffee', 'Hard candy'],
        'Jellies' => ['Jelly candies', 'Marmalade', 'Citrus slices'],
    ];

    // Pack weights and carton counts follow the supplied wholesale catalogue.
    private const array AZOV = [
        ['Creamy Milk Candies', 'M048', 'Milk candies', 1000, 4],
        ['Original Milk Candy', '570823', 'Milk candies', 1000, 4],
        ['Azov Milk Candies', 'M049', 'Milk candies', 1000, 4],
        ['Assorted Milk Candies', 'M117', 'Milk candies', 1000, 4],
        ['Toffee with Milk Filling', '53580', 'Toffee', 1000, 4],
        ['Nanobons Assorted Candy', '56543', 'Hard candy', 1000, 4],
        ['Flower Jelly Candies', 'M063', 'Jelly candies', 1000, 4],
        ['Assorted Jelly Marmalade', 'M081', 'Marmalade', 2000, 1],
        ['Fruit & Berry Mix Jelly', 'M082', 'Jelly candies', 2000, 1],
        ['Dolce Villa Citrus Slices', 'M247', 'Citrus slices', 1000, 1],
    ];

    private const array NEVSKY = [
        ['Kartoshka Praline Sweets', 'P512', 'Pralines', 500, 9],
        ['Trepet Mini Dessert', 'T501', 'Mini desserts', 500, 5],
        ['Dokanto Assorted', 'S551', 'Assorted', 500, 8],
        ['Parkur Mini – Peanut', 'A521', 'Snack bars', 500, 8],
        ['Parkur Mini – Peanut & Hazelnut', 'A517', 'Snack bars', 500, 8],
        ['Parkur Mini – Peanut & Puffed Rice', 'A522', 'Snack bars', 500, 8],
        ['Parkur Mini – Peanut & Sunflower Seeds', 'PARKUR-SUNFLOWER', 'Snack bars', 500, 8, '4640075008974'],
    ];

    /** @return list<string> */
    public static function skus(): array
    {
        return array_map(fn (array $item) => 'MA-'.$item[1], [...self::AZOV, ...self::NEVSKY]);
    }

    public function run(bool $importWholesale = true): void
    {
        DB::transaction(function () use ($importWholesale): void {
            $categories = $this->categories();
            $products = [];
            $variants = [];
            $attachments = [];
            $items = [...self::AZOV, ...self::NEVSKY];
            $existingSlugs = Product::query()
                ->whereIn('slug', array_map(fn (array $item) => Str::slug($item[0]), $items))
                ->pluck('slug')->flip();
            $existingVariants = ProductVariant::query()
                ->whereIn('sku', self::skus())->orWhereIn('barcode', array_column($items, 5))
                ->get(['sku', 'barcode']);
            $existingSkus = $existingVariants->pluck('sku')->flip();
            $existingBarcodes = $existingVariants->pluck('barcode')->filter()->flip();

            foreach (['Azov' => self::AZOV, 'Nevsky Konditer' => self::NEVSKY] as $brandName => $items) {
                $brand = Brand::firstOrCreate(['slug' => Str::slug($brandName)], ['name' => $brandName, 'is_active' => true]);

                foreach ($items as $item) {
                    [$name, $code, $category, $weight, $cartonSize] = $item;
                    $sku = 'MA-'.$code;
                    $barcode = $item[5] ?? null;
                    $slug = Str::slug($name);
                    if ($existingSlugs->has($slug) || $existingSkus->has($sku)
                        || ($barcode !== null && $existingBarcodes->has($barcode))) {
                        continue;
                    }

                    $products[$slug] = [
                        'name' => $name,
                        'slug' => $slug,
                        'brand_id' => $brand->id,
                        'category_id' => $categories[$category],
                        'is_active' => false,
                        'image_mode' => Product::IMAGES_SHARED,
                    ];
                    $variants[$slug] = [
                        'sku' => $sku,
                        'barcode' => $barcode,
                        'name' => $weight >= 1000 ? ($weight / 1000).' kg pack' : "{$weight} g pack",
                        'retail_unit' => ProductVariant::PACK,
                        'net_weight_grams' => $weight,
                        'carton_size' => $cartonSize,
                        'price' => 0,
                        'is_default' => true,
                        'sort_order' => 1,
                    ];

                    $path = 'meridian-assets/assets/catalogue/'.($barcode ?? $code).'.webp';
                    if (is_file(public_path($path))) {
                        $attachments[$slug] = [
                            'path' => $path, 'alt_text' => $name, 'is_primary' => true, 'sort_order' => 0,
                        ];
                    }
                }
            }

            Product::query()->fillAndInsert(array_values($products));
            $productIds = Product::query()->whereIn('slug', array_keys($products))->pluck('id', 'slug');
            foreach ($variants as $slug => &$variant) {
                $variant['product_id'] = $productIds[$slug];
            }
            unset($variant);
            foreach ($attachments as $slug => &$attachment) {
                $attachment['product_id'] = $productIds[$slug];
            }
            unset($attachment);
            ProductVariant::query()->fillAndInsert(array_values($variants));
            ProductAttachment::query()->fillAndInsert(array_values($attachments));

            $this->call([
                MeridianCollectionSeeder::class,
                MeridianFoodInformationSeeder::class,
                MeridianCatalogueCopySeeder::class,
            ]);
            if ($importWholesale && $variants !== []) {
                WholesaleCatalogueImport::fromRetail(array_column($variants, 'sku'));
            }
        });
    }

    private function categories(): array
    {
        $ids = [];

        foreach (self::CATEGORIES as $name => $children) {
            $parent = Category::firstOrCreate(['slug' => Str::slug($name)], ['name' => $name, 'is_active' => true]);

            foreach ($children as $sort => $child) {
                $category = Category::firstOrCreate(['slug' => Str::slug($child)], [
                    'name' => $child, 'parent_id' => $parent->id, 'is_active' => true, 'sort_order' => $sort,
                ]);
                $ids[$child] = $category->id;
            }
        }

        return $ids;
    }
}
