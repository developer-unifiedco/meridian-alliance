<?php

namespace Database\Seeders;

use App\Models\ProductVariant;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class MeridianDemoPackagingSeeder extends Seeder
{
    // Sample breakdowns use the existing pack totals and are not supplier specifications.
    private const array SAMPLES = [
        'MA-M048' => [1000, 10],
        'MA-M048-250G' => [250, 10],
        'MA-M048-3X50G' => [150, 50],
        'MA-570823' => [1000, 10],
        'MA-M049' => [1000, 10],
        'MA-M117' => [1000, 10],
        'MA-53580' => [1000, 10],
        'MA-56543' => [1000, 5],
        'MA-M063' => [1000, 10],
        'MA-M081' => [2000, 10],
        'MA-M082' => [2000, 10],
        'MA-M247' => [1000, 10],
        'MA-P512' => [500, 20],
        'MA-T501' => [500, 20],
        'MA-S551' => [500, 10],
        'MA-A521' => [500, 20],
        'MA-A517' => [500, 20],
        'MA-A522' => [500, 20],
        'MA-PARKUR-SUNFLOWER' => [500, 20],
    ];

    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Sample packaging is for local development and testing.');
        }

        DB::transaction(function (): void {
            $variants = ProductVariant::query()
                ->where('retail_unit', ProductVariant::PACK)
                ->whereIn('sku', array_keys(self::SAMPLES))
                ->where(fn ($query) => $query->whereNull('units_per_pack')->orWhereNull('unit_weight_grams'))
                ->lockForUpdate()->get();

            foreach ($variants as $variant) {
                [$total, $sampleWeight] = self::SAMPLES[$variant->sku];
                if ($variant->net_weight_grams !== $total) {
                    continue;
                }

                $count = $variant->units_per_pack;
                $weight = $variant->unit_weight_grams;
                $knownQuantity = $count ?? $weight ?? $sampleWeight;
                if ($knownQuantity < 1 || $total % $knownQuantity !== 0) {
                    continue;
                }

                $variant->updateQuietly([
                    'units_per_pack' => $count ?? intdiv($total, $knownQuantity),
                    'unit_weight_grams' => $weight ?? ($count === null ? $sampleWeight : intdiv($total, $count)),
                ]);
            }
        });
    }
}
