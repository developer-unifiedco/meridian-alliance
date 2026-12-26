<?php

namespace Database\Seeders;

use App\Models\Collection;
use App\Models\ProductVariant;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class MeridianCollectionSeeder extends Seeder
{
    public function run(): void
    {
        $definitions = File::json(resource_path('commerce/frontend/src/shop-collections.json'));
        $groups = File::json(resource_path('commerce/frontend/src/catalogue.json'));
        $items = array_merge(...array_column($groups, 'products'));
        $skus = array_column($items, 'sku', 'code');
        $products = ProductVariant::query()->whereIn('sku', array_values($skus))->pluck('product_id', 'sku');

        DB::transaction(function () use ($definitions, $skus, $products): void {
            foreach ($definitions as $index => $definition) {
                $collection = Collection::query()->firstOrCreate(
                    ['slug' => $definition['id']],
                    ['name' => $definition['title'], 'type' => 'product', 'sort_order' => $index + 1],
                );

                if (! $collection->wasRecentlyCreated) {
                    continue;
                }

                $members = [];
                foreach ($definition['codes'] as $position => $code) {
                    $productId = $products->get($skus[$code] ?? '');
                    if ($productId !== null) {
                        $members[$productId] ??= ['sort_order' => $position + 1];
                    }
                }
                $collection->products()->attach($members);
            }
        });
    }
}
