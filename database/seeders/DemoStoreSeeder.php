<?php

namespace Database\Seeders;

use App\Exceptions\DemoStoreConflict;
use App\Inventory\StockLevels;
use App\Models\Country;
use App\Support\StorefrontContent;
use App\Support\StorefrontPages;
use App\Wholesale\WholesaleCatalogueImport;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DemoStoreSeeder extends Seeder
{
    public const array STAGES = [
        'markets' => 'Markets and checkout settings',
        'catalogue' => 'Products, brands, categories and collections',
        'inventory' => 'Retail prices and warehouse stock',
        'wholesale' => 'Wholesale catalogue and cartons',
        'pages' => 'Home, navigation and shop pages',
        'translations' => 'English and Arabic storefront copy',
    ];

    private const array MARKETS = [
        'QA' => ['QAR', 'قطر', 'Qatar warehouse', 'Asia/Qatar', 15, 150, 1, 3],
        'AE' => ['AED', 'الإمارات العربية المتحدة', 'UAE warehouse', 'Asia/Dubai', 20, 200, 2, 4],
    ];

    public function run(): void
    {
        $this->restore(function (string $stage, string $status): void {
            if ($status === 'complete') {
                $this->command?->info(self::STAGES[$stage]);
            }
        });
    }

    /** @param (Closure(string, string): void)|null $progress */
    public function restore(?Closure $progress = null, ?Closure $administrator = null): void
    {
        Model::withoutEvents(fn () => DB::transaction(function () use ($progress, $administrator): void {
            if (DB::connection()->getDriverName() === 'pgsql') {
                DB::statement("SET LOCAL lock_timeout = '10s'");
                DB::statement("SET LOCAL statement_timeout = '30s'");
            }

            $step = static function (string $stage, Closure $work) use ($progress): void {
                $progress?->__invoke($stage, 'running');
                $work();
                $progress?->__invoke($stage, 'complete');
            };

            // Serialize setup runs on the storefront settings singleton.
            DB::table('site_settings')->insertOrIgnore(['id' => 1]);
            DB::table('site_settings')->where('id', 1)->lockForUpdate()->first();

            if ($administrator !== null) {
                $step('admin', $administrator);
            }
            $step('markets', $this->seedMarkets(...));
            $step('catalogue', fn () => $this->call(MeridianCatalogueSeeder::class, parameters: ['importWholesale' => false]));
            $step('inventory', fn () => app(MeridianFrontendSeeder::class)->seedInventory(app(StockLevels::class)));
            $step('wholesale', fn () => WholesaleCatalogueImport::fromRetail(MeridianCatalogueSeeder::skus()));
            $step('pages', $this->seedPages(...));
            $step('translations', $this->seedCopy(...));
        }));
    }

    private function seedMarkets(): void
    {
        foreach (self::MARKETS as $code => [$currency, $nameAr, $warehouse, $timezone, $fee, $threshold, $minDays, $maxDays]) {
            $country = Country::query()->whereKey($code)->lockForUpdate()->first()
                ?? Country::create(['code' => $code, 'currency_code' => $currency, 'is_active' => true]);

            if ($country->currency_code !== $currency) {
                throw new DemoStoreConflict("Set the {$code} market currency to {$currency} before importing its demo prices.");
            }

            $country->warehouse()->firstOrCreate([], ['name' => $warehouse, 'timezone' => $timezone]);
            if ($country->wasRecentlyCreated || (
                $country->created_at?->equalTo($country->updated_at)
                && $country->delivery_fee === ($code === 'QA' ? '0.00' : null)
                && $country->delivery_enabled === ($code === 'QA')
                && $country->free_delivery_threshold === null
                && $country->delivery_min_days === null
                && $country->delivery_max_days === null
                && ! $country->online_payment_enabled
                && ! $country->cash_on_delivery_enabled
                && ! $country->deliveryAreas()->exists()
            )) {
                $country->fill([
                    'delivery_enabled' => true,
                    'delivery_fee' => $fee,
                    'free_delivery_threshold' => $threshold,
                    'delivery_min_days' => $minDays,
                    'delivery_max_days' => $maxDays,
                    'cash_on_delivery_enabled' => true,
                ]);
            }

            if (blank($country->name_ar)) {
                $country->name_ar = $nameAr;
            }
            $country->save();
        }
    }

    private function seedPages(): void
    {
        $now = now();
        foreach (StorefrontPages::PAGES as $page) {
            DB::table('storefront_pages')->insertOrIgnore([
                'page' => $page,
                'settings' => json_encode(StorefrontPages::defaults($page), JSON_THROW_ON_ERROR),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    private function seedCopy(): void
    {
        $arabic = StorefrontContent::starterArabic();
        $now = now();
        $rows = StorefrontContent::sources()->map(fn (array $entry, string $key) => [
            'key' => $key,
            'english' => $entry['source'],
            'arabic' => $arabic[$entry['source']] ?? null,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        foreach ($rows->chunk(100) as $chunk) {
            DB::table('storefront_copy')->insertOrIgnore($chunk->values()->all());
        }
    }
}
