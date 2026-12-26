<?php

namespace Database\Seeders;

use Illuminate\Database\Query\Builder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class MeridianFoodInformationSeeder extends Seeder
{
    private const array RUSSIAN_CATALOGUE_SKUS = [
        'MA-M048', 'MA-570823', 'MA-M049', 'MA-M117', 'MA-53580', 'MA-56543',
        'MA-M063', 'MA-M081', 'MA-M082', 'MA-M247', 'MA-P512', 'MA-T501', 'MA-S551',
        'MA-A521', 'MA-A517', 'MA-A522', 'MA-PARKUR-SUNFLOWER',
    ];

    private const array SHELF_LIFE_SKUS = ['MA-A521', 'MA-A517', 'MA-A522', 'MA-PARKUR-SUNFLOWER', 'MA-T501'];

    private const string STORAGE = 'Store in a cool, dry place at 15–21°C and at up to 75% relative humidity. Keep out of direct sunlight.';

    private const array LABEL_FIELDS = ['ingredients', 'allergens', 'nutrition_facts'];

    // The December 2026 Meridian catalogue identifies these as Russian products.
    // Shelf lives are from the Nevsky Konditer 2026 catalogue, product pages 31 and 35.
    // The remaining details are from the supplied 500 g Parkur labels, WA0015 and WA0017.
    private const array PACK_LABELS = [
        'MA-A522' => [
            'ingredients' => 'Starch syrup, puffed rice (rice groats, sugar, wheat flour, salt), sugar, lauric cocoa butter substitute (refined, deodorized, hydrogenated, fractionated palm kernel oil), confectionery fat (refined, deodorized, fractionated palm and sunflower oils), dried milk whey, roasted peanuts, cocoa powder, skim milk powder, glycerol, emulsifiers (E471, soy lecithin), salt, cream and Milanese caramel flavourings.',
            'allergens' => 'Contains peanuts, wheat, milk and soy. May contain traces of tree nuts, egg products and sulfur dioxide.',
            'nutrition_facts' => "Per 100 g\nEnergy: 1,850 kJ / 440 kcal\nFat: 18 g\nCarbohydrate: 65 g\nProtein: 4.5 g",
            'ingredients_ar' => 'شراب النشا، أرز منفوش (جريش الأرز، سكر، دقيق القمح، ملح)، سكر، بديل زبدة الكاكاو اللوريكي (زيت نوى النخيل المكرّر والمزال الرائحة والمهدرج والمجزّأ)، دهون للحلويات (زيتا النخيل ودوّار الشمس المكرّران والمزالا الرائحة والمجزّآن)، مصل حليب مجفف، فول سوداني محمّص، مسحوق الكاكاو، مسحوق حليب منزوع الدسم، غليسرول، مستحلبات (E471، ليسيثين الصويا)، ملح، منكّهات القشدة والكراميل الميلاني.',
            'allergens_ar' => 'يحتوي على الفول السوداني والقمح والحليب والصويا. قد يحتوي على آثار من المكسرات الشجرية ومنتجات البيض وثاني أكسيد الكبريت.',
            'nutrition_facts_ar' => "لكل 100 غ\nالطاقة: 1,850 كيلوجول / 440 سعرة حرارية\nالدهون: 18 غ\nالكربوهيدرات: 65 غ\nالبروتين: 4.5 غ",
        ],
        'MA-PARKUR-SUNFLOWER' => [
            'ingredients' => 'Starch syrup, roasted sunflower kernels, sugar, cocoa butter substitute (refined, deodorized, hydrogenated, fractionated palm kernel oil), confectionery fat (refined, deodorized, fractionated palm and sunflower oils), dried milk whey, roasted peanuts, cocoa powder, skim milk powder, glycerol, emulsifiers (E471, soy lecithin), salt, cream and halva flavourings.',
            'allergens' => 'Contains peanuts, milk and soy. May contain traces of tree nuts, gluten and sulfur dioxide.',
            'nutrition_facts' => "Per 100 g\nEnergy: 2,070 kJ / 490 kcal\nFat: 29 g\nCarbohydrate: 51 g\nProtein: 7.5 g",
            'ingredients_ar' => 'شراب النشا، لبّ بذور دوّار الشمس المحمّص، سكر، بديل زبدة الكاكاو (زيت نوى النخيل المكرّر والمزال الرائحة والمهدرج والمجزّأ)، دهون للحلويات (زيتا النخيل ودوّار الشمس المكرّران والمزالا الرائحة والمجزّآن)، مصل حليب مجفف، فول سوداني محمّص، مسحوق الكاكاو، مسحوق حليب منزوع الدسم، غليسرول، مستحلبات (E471، ليسيثين الصويا)، ملح، منكّهات القشدة والحلاوة الطحينية.',
            'allergens_ar' => 'يحتوي على الفول السوداني والحليب والصويا. قد يحتوي على آثار من المكسرات الشجرية والغلوتين وثاني أكسيد الكبريت.',
            'nutrition_facts_ar' => "لكل 100 غ\nالطاقة: 2,070 كيلوجول / 490 سعرة حرارية\nالدهون: 29 غ\nالكربوهيدرات: 51 غ\nالبروتين: 7.5 غ",
        ],
    ];

    public function run(): void
    {
        $this->fillMissing(self::RUSSIAN_CATALOGUE_SKUS, 'origin_country_code', 'RU');
        $this->fillMissing(self::SHELF_LIFE_SKUS, 'shelf_life', '12 months');
        $this->fillMissing(array_keys(self::PACK_LABELS), 'storage_instructions', self::STORAGE);

        foreach (self::PACK_LABELS as $sku => $fields) {
            foreach (self::LABEL_FIELDS as $field) {
                $this->fillMissing([$sku], $field, $fields[$field]);
            }
        }
    }

    public function fillArabic(): void
    {
        $this->translate(self::RUSSIAN_CATALOGUE_SKUS, 'origin_country_code', 'RU', 'origin_ar', 'روسيا');
        $this->translate(self::SHELF_LIFE_SKUS, 'shelf_life', '12 months', 'shelf_life_ar', '12 شهراً');
        $this->translate(
            array_keys(self::PACK_LABELS),
            'storage_instructions',
            self::STORAGE,
            'storage_instructions_ar',
            'يُحفظ في مكان بارد وجاف عند درجة حرارة تتراوح بين 15 و21°م ورطوبة نسبية لا تتجاوز 75٪. يُحفظ بعيداً عن أشعة الشمس المباشرة.',
        );

        foreach (self::PACK_LABELS as $sku => $fields) {
            foreach (self::LABEL_FIELDS as $field) {
                $this->translate([$sku], $field, $fields[$field], $field.'_ar', $fields[$field.'_ar']);
            }
        }
    }

    private function translate(array $skus, string $source, string $english, string $field, string $arabic): void
    {
        $this->products($skus)
            ->where($source, $english)
            ->where(fn ($query) => $query->whereNull($field)->orWhereRaw("trim({$field}) = ''"))
            ->update([$field => $arabic, 'updated_at' => now()]);
    }

    private function fillMissing(array $skus, string $field, string $value): void
    {
        $this->products($skus)
            ->where(fn ($query) => $query->whereNull($field)->orWhereRaw("trim({$field}) = ''"))
            ->update([$field => $value, 'updated_at' => now()]);
    }

    private function products(array $skus): Builder
    {
        return DB::table('products')
            ->whereIn('id', DB::table('product_variants')->select('product_id')->whereIn('sku', $skus));
    }
}
