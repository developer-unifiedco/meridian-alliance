<?php

namespace Database\Seeders;

use App\Exceptions\DemoStoreConflict;
use App\Inventory\StockLevels;
use App\Models\Batch;
use App\Models\Collection;
use App\Models\ProductMarket;
use App\Models\ProductVariant;
use App\Models\Stock;
use App\Models\VariantMarketPrice;
use App\Models\Warehouse;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Eloquent\Collection as ModelCollection;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class MeridianFrontendSeeder extends Seeder
{
    use WithoutModelEvents;

    /** @var array<string, array{int, int}> QAR price and AED price. */
    private const array RETAIL_PRICES = [
        'MA-M048' => [32, 35],
        'MA-570823' => [30, 33],
        'MA-M049' => [31, 34],
        'MA-M117' => [34, 37],
        'MA-53580' => [35, 38],
        'MA-56543' => [29, 32],
        'MA-M063' => [34, 37],
        'MA-M081' => [49, 54],
        'MA-M082' => [52, 56],
        'MA-M247' => [38, 42],
        'MA-P512' => [25, 28],
        'MA-T501' => [27, 31],
        'MA-S551' => [28, 32],
        'MA-A521' => [22, 25],
        'MA-A517' => [24, 27],
        'MA-A522' => [23, 26],
        'MA-PARKUR-SUNFLOWER' => [23, 26],
    ];

    private const array OFFERS = [
        'MA-A521' => ['QA' => 18, 'AE' => 21],
        'MA-M081' => ['QA' => 42, 'AE' => 46],
        'MA-M247' => ['QA' => 32, 'AE' => 36],
    ];

    private const array LOW_STOCK = [
        'QA' => ['MA-M117' => 4, 'MA-S551' => 3],
        'AE' => ['MA-53580' => 2, 'MA-A522' => 4],
    ];

    public function run(StockLevels $stockLevels): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Meridian frontend sample data is for local development and testing.');
        }

        DB::transaction(function () use ($stockLevels): void {
            $this->call([
                MeridianCatalogueSeeder::class,
                MeridianDemoPackagingSeeder::class,
                MeridianDemoFoodInformationSeeder::class,
            ]);

            $this->seedInventory($stockLevels);
        });
    }

    public function seedInventory(StockLevels $stockLevels): void
    {
        $warehouses = Warehouse::query()->whereIn('country_code', ['QA', 'AE'])
            ->get()->keyBy('country_code');

        if ($warehouses->count() !== 2) {
            throw new DemoStoreConflict('The Qatar and UAE markets must both have a warehouse.');
        }

        DB::transaction(function () use ($stockLevels, $warehouses): void {
            $featured = Collection::query()->where('type', 'product')->where('slug', 'featured')->first();
            $featuredIds = $featured?->products()->pluck('products.id')->all() ?? [];
            $variants = ProductVariant::query()->whereIn('sku', array_keys(self::RETAIL_PRICES))
                ->with(['product' => fn ($query) => $query->withExists('markets')])
                ->withExists('marketPrices')->orderBy('id')->lockForUpdate()->get()->keyBy('sku');
            $listings = [];
            $marketPrices = [];

            foreach (self::RETAIL_PRICES as $sku => [$qar, $aed]) {
                $variant = $variants->get($sku);
                if ($variant === null) {
                    throw new DemoStoreConflict("The retail SKU {$sku} is missing. Check for a product with a conflicting slug or barcode.");
                }

                $product = $variant->product;
                if (! $product->getAttribute('markets_exists')) {
                    $product->update([
                        'is_active' => true,
                        'is_featured' => $product->is_featured || in_array($product->id, $featuredIds, true),
                    ]);
                }
                if (! $variant->getAttribute('market_prices_exists')) {
                    $variant->update(['is_active' => true]);
                }

                $prices = ['QA' => $qar, 'AE' => $aed];
                foreach ($warehouses as $code => $warehouse) {
                    $listings[$code.'-'.$product->id] = [
                        'product_id' => $product->id, 'country_code' => $code, 'is_active' => true,
                    ];
                    $marketPrices[] = [
                        'product_variant_id' => $variant->id, 'country_code' => $code,
                        'regular_price' => $prices[$code], 'offer_price' => self::OFFERS[$sku][$code] ?? null,
                    ];
                }
            }

            ProductMarket::query()->insertOrIgnore(array_values($listings));
            VariantMarketPrice::query()->insertOrIgnore($marketPrices);

            foreach ($warehouses as $warehouse) {
                $this->seedWarehouse($variants, $warehouse, $stockLevels);
            }
        });
    }

    /** @param ModelCollection<string, ProductVariant> $variants */
    private function seedWarehouse(ModelCollection $variants, Warehouse $warehouse, StockLevels $stockLevels): void
    {
        $variantIds = $variants->modelKeys();
        $existingLots = Batch::query()->where('warehouse_id', $warehouse->id)
            ->whereIn('product_variant_id', $variantIds)->distinct()->pluck('product_variant_id')->flip();
        $existingStocks = Stock::query()->where('warehouse_id', $warehouse->id)
            ->whereIn('product_variant_id', $variantIds)->pluck('product_variant_id')->flip();

        $newLots = [];
        $recalculate = [];
        foreach (array_keys(self::RETAIL_PRICES) as $position => $sku) {
            $variant = $variants->get($sku);
            if ($existingLots->has($variant->id)) {
                continue;
            }
            array_push($newLots, ...$this->demoLots($variant, $warehouse, $position));
            if ($existingStocks->has($variant->id)) {
                $recalculate[] = $variant;
            }
        }
        Batch::query()->fillAndInsert($newLots);
        foreach ($recalculate as $variant) {
            $stockLevels->sync($variant, $warehouse);
        }

        $newStockIds = array_values(array_diff($variantIds, $existingStocks->keys()->all()));
        if ($newStockIds === []) {
            return;
        }

        $quantities = StockLevels::sellableBatches($warehouse)->whereIn('product_variant_id', $newStockIds)
            ->selectRaw('product_variant_id, SUM(quantity) AS quantity')->groupBy('product_variant_id')
            ->pluck('quantity', 'product_variant_id');
        Stock::query()->fillAndInsertOrIgnore(array_map(fn (int $id) => [
            'warehouse_id' => $warehouse->id,
            'product_variant_id' => $id,
            'quantity' => (int) $quantities->get($id, 0),
        ], $newStockIds));
    }

    private function demoLots(ProductVariant $variant, Warehouse $warehouse, int $position): array
    {
        $country = $warehouse->country_code;
        $today = today($warehouse->timezone)->toImmutable();
        $quantity = self::LOW_STOCK[$country][$variant->sku] ?? (($country === 'QA' ? 24 : 14) + ($position % 6) * 4);
        $batchNumber = "DEMO-{$country}-{$variant->sku}";
        $identity = ['warehouse_id' => $warehouse->id, 'product_variant_id' => $variant->id];

        $lots = [[
            ...$identity,
            'batch_number' => $batchNumber,
            'quantity' => $quantity,
            'manufactured_at' => $today->subDays(21),
            'expires_at' => $today->addDays(90 + ($position % 5) * 30),
        ]];

        if (in_array($variant->sku, ['MA-A521', 'MA-M247'], true)) {
            $lots[] = [
                ...$identity,
                'batch_number' => $batchNumber.'-B',
                'quantity' => 6,
                'manufactured_at' => $today->subDays(42),
                'expires_at' => $today->addDays($country === 'QA' ? 31 : 45),
            ];
        }

        return $lots;
    }
}
