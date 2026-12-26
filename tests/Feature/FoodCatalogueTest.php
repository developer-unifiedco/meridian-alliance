<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Warehouse;
use App\Models\WholesaleProduct;
use Database\Seeders\MeridianCatalogueCopySeeder;
use Database\Seeders\MeridianCatalogueSeeder;
use Database\Seeders\MeridianDemoFoodInformationSeeder;
use Database\Seeders\MeridianDemoPackagingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Inertia\Testing\AssertableInertia as Assert;
use RuntimeException;
use Tests\TestCase;

class FoodCatalogueTest extends TestCase
{
    use RefreshDatabase;

    public function test_wholesale_catalogue_lists_each_meridian_sku_with_the_correct_carton(): void
    {
        $this->seed(MeridianCatalogueSeeder::class);
        $variants = ProductVariant::query()->get()->keyBy('sku');
        $items = collect(File::json(resource_path('commerce/frontend/src/catalogue.json')))
            ->pluck('products')->collapse();
        $this->assertEqualsCanonicalizing($variants->keys()->all(), $items->pluck('sku')->all());

        foreach ($items as $item) {
            $variant = $variants[$item['sku']];
            $grams = $variant->net_weight_grams;
            $size = $grams >= 1000 ? ($grams / 1000).' kg' : $grams.' g';
            $this->assertSame($variant->carton_size === 1 ? $size.' box' : $variant->carton_size.' × '.$size, $item['pack']);
            $this->assertSame(($variant->carton_size * $grams / 1000).' kg', $item['weight']);
            $this->assertArrayNotHasKey('price', $item);
        }
    }

    public function test_meridian_seeder_creates_hidden_catalogue_drafts_and_preserves_edits(): void
    {
        $this->seed(MeridianCatalogueSeeder::class);

        $this->assertDatabaseCount('products', 17);
        $this->assertDatabaseCount('product_variants', 17);
        $this->assertDatabaseCount('categories', 13);
        $this->assertDatabaseCount('collections', 3);
        $bestSellers = Collection::query()->where('slug', 'best-sellers')->firstOrFail();
        $this->assertSame(['Parkur Mini – Peanut', 'Nanobons Assorted Candy', 'Assorted Jelly Marmalade', 'Kartoshka Praline Sweets'],
            $bestSellers->products()->pluck('products.name')->all());
        $bestSellers->products()->detach();
        $this->assertSame(0, Product::query()->where('is_active', true)->count());
        $variant = ProductVariant::query()->where('sku', 'MA-PARKUR-SUNFLOWER')->firstOrFail();
        $this->assertSame('4640075008974', $variant->barcode);
        $this->assertSame(8, $variant->carton_size);
        $this->assertSame(500, $variant->net_weight_grams);
        $this->assertSame('RU', $variant->product->origin_country_code);
        $this->assertSame('12 months', $variant->product->shelf_life);
        $this->assertStringContainsString('Contains peanuts, milk and soy.', $variant->product->allergens);
        $this->assertStringContainsString('490 kcal', $variant->product->nutrition_facts);
        $this->assertNull(ProductVariant::query()->where('sku', 'MA-M048')->firstOrFail()->product->allergens);
        $this->assertDatabaseHas('product_attachments', ['path' => 'meridian-assets/assets/catalogue/A521.webp']);

        $variant->update(['price' => 12]);
        $variant->product->update(['allergens' => 'Updated from the current pack.', 'storage_instructions' => null]);
        $this->seed(MeridianCatalogueSeeder::class);
        $this->assertDatabaseCount('products', 17);
        $this->assertEquals(12, $variant->fresh()->price);
        $this->assertSame('Updated from the current pack.', $variant->product->fresh()->allergens);
        $this->assertStringContainsString('15–21°C', $variant->product->fresh()->storage_instructions);
        $this->assertFalse($bestSellers->products()->exists());
        $this->get(route('products.show', ['id' => $variant->product_id]))->assertNotFound();
    }

    public function test_catalogue_copy_fills_missing_translations_without_translating_unrelated_edits(): void
    {
        $this->seed(MeridianCatalogueSeeder::class);
        $variant = ProductVariant::query()->where('sku', 'MA-A522')->firstOrFail();
        $product = $variant->product;
        $wholesale = WholesaleProduct::query()->whereHas('variants', fn ($variants) => $variants->where('sku', 'MA-A522'))->firstOrFail();
        $this->assertSame('عبوة 500 غ', $variant->name_ar);
        $this->assertStringContainsString('440 سعرة حرارية', $product->nutrition_facts_ar);
        $this->assertSame($product->allergens_ar, $wholesale->food_information['allergens_ar']);

        $product->updateQuietly(['description' => 'A new description', 'description_ar' => null, 'name_ar' => 'اسم مخصّص']);
        $variant->updateQuietly(['name_ar' => '   ']);
        $wholesale->updateQuietly(['food_information' => ['origin_country_code' => 'RU']]);
        $this->seed(MeridianCatalogueCopySeeder::class);

        $this->assertSame('A new description', $product->fresh()->description);
        $this->assertNull($product->fresh()->description_ar);
        $this->assertSame('اسم مخصّص', $product->fresh()->name_ar);
        $this->assertSame('عبوة 500 غ', $variant->fresh()->name_ar);
        $this->assertSame($product->flavour, $wholesale->fresh()->food_information['flavour']);
        $this->assertSame($product->flavour_ar, $wholesale->fresh()->food_information['flavour_ar']);
    }

    public function test_admin_can_save_food_information_and_expose_it_on_the_product_page(): void
    {
        $this->signInAdmin();
        $item = $this->productInput();
        $item['product_photo'] = 'assets/images/IMG-20261219-WA0010.jpg';
        $this->from('/admin/products')->post('/admin/products', $item)->assertRedirect('/admin/products')->assertSessionHasNoErrors();

        $product = Product::where('slug', 'sample-pralines')->firstOrFail();
        $variant = $product->variants()->firstOrFail();
        $this->assertSame('0123456789012', $variant->barcode);
        $this->assertSame(6, $variant->units_per_pack);
        $this->assertSame(8, $variant->carton_size);
        $this->assertDatabaseHas('product_attachments', ['product_id' => $product->id, 'path' => $item['product_photo']]);
        $product->markets()->create(['country_code' => 'QA', 'is_active' => true]);
        $variant->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 15]);
        $local = Warehouse::query()->where('country_code', 'QA')->firstOrFail();
        $other = Warehouse::query()->where('country_code', 'AE')->firstOrFail();
        $expiry = today($local->timezone)->addMonth()->toDateString();
        foreach ([
            [$local, 'EXPIRED', today($local->timezone)->subDay()->toDateString()],
            [$local, 'EARLIEST', $expiry],
            [$local, 'LATER', today($local->timezone)->addMonths(2)->toDateString()],
            [$other, 'OTHER-MARKET', today($other->timezone)->addWeek()->toDateString()],
        ] as [$warehouse, $batch, $date]) {
            $variant->batches()->create([
                'warehouse_id' => $warehouse->id, 'batch_number' => $batch, 'quantity' => 8, 'expires_at' => $date,
            ]);
        }

        $this->get(route('products.show', ['id' => $product->id]))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('product-details')
            ->where('foodInformation.Flavour', 'Chocolate')
            ->where('foodInformation.Ingredients', 'Cocoa, sugar')
            ->where('foodInformation.Allergens', 'Contains milk.')
            ->where('foodInformation.Country of origin', 'Russia')
            ->where('foodInformation.Nutrition facts', "Per 100 g\nEnergy: 500 kcal")
            ->where("variantDetails.{$variant->id}.retailUnit", 'pack')
            ->where("variantDetails.{$variant->id}.unitsPerPack", 6)
            ->where("variantDetails.{$variant->id}.earliestExpiry", $expiry)
            ->missing("variantDetails.{$variant->id}.barcode"));
    }

    public function test_sku_and_barcode_rules_apply_to_all_variant_write_paths(): void
    {
        $this->signInAdmin();
        $item = $this->productInput();
        $variant = $item['variants'][0];

        $this->postJson('/admin/products', [...$item, 'variants' => [[...$variant, 'sku' => 'BAD-SKU']]])
            ->assertUnprocessable()->assertJsonValidationErrors('variants.0.sku');
        $this->postJson('/admin/products', [...$item, 'variants' => [$variant, [...$variant, 'sku' => 'MA-OTHER']]])
            ->assertUnprocessable()->assertJsonValidationErrors('variants.1.barcode');

        $this->post('/admin/products', $item)->assertRedirect()->assertSessionHasNoErrors();
        $product = Product::where('slug', 'sample-pralines')->firstOrFail();
        $record = $product->variants()->firstOrFail();

        $this->postJson("/admin/products/{$product->id}/variants", [...$variant, 'barcode' => '999', 'is_default' => false, 'is_active' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('sku');
        $this->putJson("/admin/products/{$product->id}/variants", ['variants' => [[...$variant, 'id' => $record->id, 'sku' => 'bad']]])
            ->assertUnprocessable()->assertJsonValidationErrors('variants.0.sku');

        $this->put("/admin/products/{$product->id}", [...$item, 'variants' => [[...$variant, 'id' => $record->id, 'carton_size' => 10]]])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(10, $record->fresh()->carton_size);

        $record->update(['sku' => 'LEGACY001']);
        $this->put("/admin/products/{$product->id}/variants", ['variants' => [[...$variant, 'id' => $record->id, 'sku' => 'LEGACY001', 'retail_unit' => 'piece']]])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(1, $record->fresh()->units_per_pack);
    }

    public function test_retail_multipacks_calculate_total_weight_and_publish_each_variants_pack_details(): void
    {
        $this->signInAdmin();
        $item = $this->productInput();
        $multipack = [
            ...$item['variants'][0],
            'name' => 'Multipack',
            'units_per_pack' => 3,
            'unit_weight_grams' => 50,
            'market_prices' => ['QA' => ['currency' => 'QAR', 'regular_price' => 15]],
        ];
        unset($multipack['net_weight_grams']);
        $single = [
            ...$multipack,
            'name' => 'Single pack',
            'sku' => 'MA-PRALINES-1',
            'barcode' => null,
            'units_per_pack' => 1,
            'unit_weight_grams' => 50,
            'net_weight_grams' => 50,
        ];

        $item['variants'] = [$multipack, $single];
        $this->post('/admin/products', $item)->assertRedirect()->assertSessionHasNoErrors();
        $product = Product::where('slug', 'sample-pralines')->firstOrFail();
        [$pack, $one] = $product->variants;
        $this->assertSame(150, $pack->net_weight_grams);
        $this->assertSame(50, $one->net_weight_grams);
        $product->markets()->updateOrCreate(['country_code' => 'QA'], ['is_active' => true]);

        $this->getJson('/api/storefront/catalogue')->assertOk()
            ->assertJsonPath('products.0.variants.0.unitsPerPack', 3)
            ->assertJsonPath('products.0.variants.0.unitWeightGrams', 50)
            ->assertJsonPath('products.0.variants.0.netWeightGrams', 150)
            ->assertJsonPath('products.0.variants.1.netWeightGrams', 50);

        $url = "/admin/products/{$product->id}/variants";
        $rows = [[...$multipack, 'id' => $pack->id, 'units_per_pack' => 2], [...$single, 'id' => $one->id]];
        $this->put($url, ['variants' => $rows])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(100, $pack->fresh()->net_weight_grams);
        $rows[0]['units_per_pack'] = null;
        $this->putJson($url, ['variants' => $rows])->assertUnprocessable()->assertJsonValidationErrors('variants.0.units_per_pack');
        $this->assertSame(100, $pack->fresh()->net_weight_grams);
    }

    public function test_retail_pack_requires_both_packaging_fields_on_create_and_edit(): void
    {
        $this->signInAdmin();
        $item = $this->productInput();
        $variant = $item['variants'][0];
        $incomplete = [...$variant, 'units_per_pack' => null, 'unit_weight_grams' => null];
        $errors = ['variants.0.units_per_pack', 'variants.0.unit_weight_grams'];

        $this->postJson('/admin/products', [...$item, 'variants' => [$incomplete]])
            ->assertUnprocessable()->assertJsonValidationErrors($errors);
        $this->post('/admin/products', $item)->assertRedirect()->assertSessionHasNoErrors();
        $product = Product::where('slug', 'sample-pralines')->firstOrFail();
        $variantId = $product->variants()->sole()->id;
        $path = "/admin/products/{$product->id}";
        $variants = [[...$incomplete, 'id' => $variantId]];

        $this->putJson($path, [...$item, 'variants' => $variants])
            ->assertUnprocessable()->assertJsonValidationErrors($errors);
        $this->putJson($path.'/variants', ['variants' => $variants])
            ->assertUnprocessable()->assertJsonValidationErrors($errors);
        $this->postJson($path.'/variants', [...$incomplete, 'sku' => 'MA-NEW-PACK', 'barcode' => null, 'is_active' => true, 'is_default' => false])
            ->assertUnprocessable()->assertJsonValidationErrors(['units_per_pack', 'unit_weight_grams']);
        $this->assertSame(120, $product->variants()->sole()->net_weight_grams);
    }

    public function test_demo_packaging_fills_missing_values_and_preserves_recorded_counts(): void
    {
        $this->seed(MeridianCatalogueSeeder::class);
        $sunflower = ProductVariant::where('sku', 'MA-PARKUR-SUNFLOWER')->sole();
        $milk = ProductVariant::where('sku', 'MA-M048')->sole();
        $milk->updateQuietly(['units_per_pack' => 2]);

        $this->seed(MeridianDemoPackagingSeeder::class);

        $this->assertSame(25, $sunflower->refresh()->units_per_pack);
        $this->assertSame(20, $sunflower->unit_weight_grams);
        $this->assertSame(500, $sunflower->net_weight_grams);
        $this->assertSame(2, $milk->refresh()->units_per_pack);
        $this->assertSame(500, $milk->unit_weight_grams);
    }

    public function test_demo_food_labels_fill_the_catalogue_and_keep_existing_values(): void
    {
        $this->seed(MeridianCatalogueSeeder::class);
        $milk = ProductVariant::where('sku', 'MA-M048')->sole()->product;
        $milk->updateQuietly(['storage_instructions' => 'Recorded from the pack.']);
        $wholesale = WholesaleProduct::whereHas('variants', fn ($variants) => $variants->where('sku', 'MA-M048'))->sole();
        $wholesale->updateQuietly(['food_information' => ['shelf_life' => 'Recorded shelf life.']]);
        $sunflower = ProductVariant::where('sku', 'MA-PARKUR-SUNFLOWER')->sole()->product;
        $verifiedNutrition = $sunflower->nutrition_facts;

        $this->seed(MeridianDemoFoodInformationSeeder::class);

        foreach (Product::all() as $product) {
            foreach (['ingredients', 'allergens', 'nutrition_facts', 'shelf_life', 'storage_instructions'] as $field) {
                $this->assertNotEmpty($product->{$field}, "{$product->name} is missing {$field}.");
            }
        }
        $this->assertStringStartsWith('Demo sample per 100 g', $milk->refresh()->nutrition_facts);
        $this->assertStringContainsString('Saturated fat: 4.5 g', $milk->nutrition_facts);
        $this->assertStringStartsWith('بيانات تجريبية لكل 100 غ', $milk->nutrition_facts_ar);
        $this->assertStringContainsString('Check the package for actual allergens.', $milk->allergens);
        $this->assertSame('Recorded from the pack.', $milk->storage_instructions);
        $this->assertNull($milk->storage_instructions_ar);
        $this->assertSame($verifiedNutrition, $sunflower->refresh()->nutrition_facts);
        $this->assertSame('Recorded shelf life.', $wholesale->refresh()->food_information['shelf_life']);
        $this->assertArrayNotHasKey('shelf_life_ar', $wholesale->food_information);
        $this->assertSame($milk->nutrition_facts, $wholesale->food_information['nutrition_facts']);

        $this->seed(MeridianDemoFoodInformationSeeder::class);
        $this->assertSame($milk->nutrition_facts_ar, $milk->fresh()->nutrition_facts_ar);
    }

    public function test_demo_food_labels_are_blocked_in_production(): void
    {
        $this->app->instance('env', 'production');
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('Sample food labels are for local development and testing.');

        (new MeridianDemoFoodInformationSeeder)->run();
    }

    private function signInAdmin(): void
    {
        $this->actingAs(Admin::create([
            'name' => 'Catalogue Admin', 'email' => 'food-catalogue@example.test', 'password' => 'test-password', 'is_active' => true,
        ]), 'admin');
    }

    private function productInput(): array
    {
        $brand = Brand::create(['name' => 'Sample Brand', 'slug' => 'sample-brand']);
        $category = Category::create(['name' => 'Pralines', 'slug' => 'pralines']);

        return [
            'name' => 'Sample Pralines', 'brand_id' => $brand->id, 'category_id' => $category->id,
            'flavour' => 'Chocolate', 'ingredients' => 'Cocoa, sugar', 'allergens' => 'Contains milk.', 'nutrition_facts' => "Per 100 g\nEnergy: 500 kcal",
            'origin_country_code' => 'RU', 'shelf_life' => '6 months', 'storage_instructions' => 'Store in a cool, dry place.',
            'variants' => [[
                'name' => '6-piece pack', 'sku' => 'MA-PRALINES-6', 'barcode' => '0123456789012',
                'retail_unit' => 'pack', 'units_per_pack' => 6, 'unit_weight_grams' => 20, 'carton_size' => 8, 'net_weight_grams' => 120, 'price' => 15,
            ]],
        ];
    }
}
