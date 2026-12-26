<?php

namespace Database\Seeders;

use App\Exceptions\DemoStoreConflict;
use App\Inventory\StockLevels;
use App\Models\Collection;
use App\Models\ProductVariant;
use App\Models\Warehouse;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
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

            $position = 0;
            foreach (self::RETAIL_PRICES as $sku => [$qar, $aed]) {
                $variant = ProductVariant::query()->where('sku', $sku)->lockForUpdate()->first();
                if ($variant === null) {
                    throw new DemoStoreConflict("The retail SKU {$sku} is missing. Check for a product with a conflicting slug or barcode.");
                }

                $product = $variant->product;
                if (! $product->markets()->exists()) {
                    $product->update([
                        'is_active' => true,
                        'is_featured' => $product->is_featured || in_array($product->id, $featuredIds, true),
                    ]);
                }
                if (! $variant->marketPrices()->exists()) {
                    $variant->update(['is_active' => true]);
                }

                $prices = ['QA' => $qar, 'AE' => $aed];
                foreach ($warehouses as $code => $warehouse) {
                    $product->markets()->firstOrCreate(['country_code' => $code], ['is_active' => true]);
                    $variant->marketPrices()->firstOrCreate(
                        ['country_code' => $code],
                        ['regular_price' => $prices[$code], 'offer_price' => self::OFFERS[$sku][$code] ?? null],
                    );
                    $this->receiveStock($variant, $warehouse, $position, $stockLevels);
                }
                $position++;
            }
        });
    }

    private function receiveStock(ProductVariant $variant, Warehouse $warehouse, int $position, StockLevels $stockLevels): void
    {
        $country = $warehouse->country_code;
        $batchNumber = "DEMO-{$country}-{$variant->sku}";
        $today = today($warehouse->timezone)->toImmutable();
        $quantity = self::LOW_STOCK[$country][$variant->sku] ?? (($country === 'QA' ? 24 : 14) + ($position % 6) * 4);

        if ($variant->batches()->where('warehouse_id', $warehouse->id)->exists()) {
            if (! $variant->stocks()->where('warehouse_id', $warehouse->id)->exists()) {
                $stockLevels->sync($variant, $warehouse);
            }

            return;
        }

        $variant->batches()->create([
            'warehouse_id' => $warehouse->id,
            'batch_number' => $batchNumber,
            'quantity' => $quantity,
            'manufactured_at' => $today->subDays(21),
            'expires_at' => $today->addDays(90 + ($position % 5) * 30),
        ]);

        if (in_array($variant->sku, ['MA-A521', 'MA-M247'], true)) {
            $variant->batches()->create([
                'warehouse_id' => $warehouse->id,
                'batch_number' => $batchNumber.'-B',
                'quantity' => 6,
                'manufactured_at' => $today->subDays(42),
                'expires_at' => $today->addDays($country === 'QA' ? 31 : 45),
            ]);
        }

        $stockLevels->sync($variant, $warehouse);
    }
}
