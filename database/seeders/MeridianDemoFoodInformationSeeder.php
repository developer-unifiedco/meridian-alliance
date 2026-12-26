<?php

namespace Database\Seeders;

use App\Models\Product;
use App\Models\WholesaleProduct;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use RuntimeException;

/**
 * @phpstan-type Nutrition array{fat: float, saturates: float, carbohydrate: float, sugars: float, fibre: float, protein: float, salt: float}
 * @phpstan-type Profile array{skus: list<string>, ingredients: string, ingredients_ar: string, allergens: string, allergens_ar: string, nutrition: Nutrition, shelf_life_months: int}
 */
class MeridianDemoFoodInformationSeeder extends Seeder
{
    private const array FIELDS = ['ingredients', 'allergens', 'nutrition_facts', 'shelf_life', 'storage_instructions'];

    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Sample food labels are for local development and testing.');
        }

        $samples = [];
        foreach (File::json(database_path('demo/meridian-food-information.json')) as $profile) {
            $fields = $this->sampleFields($profile);
            foreach ($profile['skus'] as $sku) {
                $samples[$sku] = $fields;
            }
        }

        DB::transaction(function () use ($samples): void {
            $skus = array_keys($samples);
            $matchedVariants = fn ($variants) => $variants->whereIn('sku', $skus);

            foreach (Product::query()->withWhereHas('variants', $matchedVariants)->orderBy('id')->lockForUpdate()->get() as $product) {
                $sample = $samples[$product->variants->first()->sku];
                $updates = $this->missingFields($product->getAttributes(), $sample);
                if ($updates !== []) {
                    $product->updateQuietly($updates);
                }
            }

            foreach (WholesaleProduct::query()->withWhereHas('variants', $matchedVariants)->orderBy('id')->lockForUpdate()->get() as $product) {
                $sample = $samples[$product->variants->first()->sku];
                $food = $product->food_information ?? [];
                if (! is_array($food)) {
                    continue;
                }

                $updates = $this->missingFields($food, $sample);
                if ($updates !== []) {
                    $product->updateQuietly(['food_information' => array_replace($food, $updates)]);
                }
            }
        });
    }

    /**
     * @param  Profile  $profile
     * @return array<string, string>
     */
    private function sampleFields(array $profile): array
    {
        $months = $profile['shelf_life_months'];

        return [
            'ingredients' => 'Demo sample — '.$profile['ingredients'],
            'ingredients_ar' => 'بيانات تجريبية — '.$profile['ingredients_ar'],
            'allergens' => 'Demo sample — '.$profile['allergens'].' Check the package for actual allergens.',
            'allergens_ar' => 'بيانات تجريبية — '.$profile['allergens_ar'].' تحقّق من العبوة لمعرفة مسبّبات الحساسية الفعلية.',
            'shelf_life' => "Demo sample — {$months} months",
            'shelf_life_ar' => "بيانات تجريبية — {$months} شهرًا",
            'storage_instructions' => 'Demo sample — Store sealed in a cool, dry place away from direct sunlight.',
            'storage_instructions_ar' => 'بيانات تجريبية — تُحفظ العبوة مغلقة في مكان بارد وجاف بعيدًا عن أشعة الشمس المباشرة.',
            ...$this->nutritionFacts($profile['nutrition']),
        ];
    }

    /**
     * @param  Nutrition  $nutrition
     * @return array{nutrition_facts: string, nutrition_facts_ar: string}
     */
    private function nutritionFacts(array $nutrition): array
    {
        $availableCarbohydrateAndProtein = $nutrition['carbohydrate'] + $nutrition['protein'];
        $kilojoules = round(17 * $availableCarbohydrateAndProtein + 37 * $nutrition['fat'] + 8 * $nutrition['fibre']);
        $kilocalories = round(4 * $availableCarbohydrateAndProtein + 9 * $nutrition['fat'] + 2 * $nutrition['fibre']);
        $lines = ['Demo sample per 100 g', "Energy: {$kilojoules} kJ / {$kilocalories} kcal"];
        $linesAr = ['بيانات تجريبية لكل 100 غ', "الطاقة: {$kilojoules} كيلوجول / {$kilocalories} سعرة حرارية"];

        $labels = [
            'fat' => ['Fat', 'الدهون'],
            'saturates' => ['Saturated fat', 'الدهون المشبعة'],
            'carbohydrate' => ['Carbohydrate', 'الكربوهيدرات'],
            'sugars' => ['Sugars', 'السكريات'],
            'fibre' => ['Fibre', 'الألياف'],
            'protein' => ['Protein', 'البروتين'],
            'salt' => ['Salt', 'الملح'],
        ];
        foreach ($labels as $field => [$english, $arabic]) {
            $lines[] = "{$english}: {$nutrition[$field]} g";
            $linesAr[] = "{$arabic}: {$nutrition[$field]} غ";
        }

        return ['nutrition_facts' => implode("\n", $lines), 'nutrition_facts_ar' => implode("\n", $linesAr)];
    }

    /**
     * @param  array<string, mixed>  $current
     * @param  array<string, string>  $sample
     * @return array<string, string>
     */
    private function missingFields(array $current, array $sample): array
    {
        $updates = [];
        foreach (self::FIELDS as $field) {
            $source = $current[$field] ?? null;
            if (blank($source)) {
                $updates[$field] = $sample[$field];
            } elseif ($source !== $sample[$field]) {
                continue;
            }

            $translation = $field.'_ar';
            if (blank($current[$translation] ?? null)) {
                $updates[$translation] = $sample[$translation];
            }
        }

        return $updates;
    }
}
