<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Country;
use App\Models\Product;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\ShoppingCountry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CountryCatalogueTest extends TestCase
{
    use RefreshDatabase;

    public function test_catalogue_and_product_detail_use_the_visit_country_and_its_offer(): void
    {
        $product = $this->product();
        $variant = $product->variants()->firstOrFail();
        $onlyQatar = $this->product('Second Chocolate');
        $onlyQatar->markets()->create(['country_code' => 'QA', 'is_active' => true]);
        $onlyQatar->variants()->firstOrFail()->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 12]);

        foreach (['QA' => [20, null], 'AE' => [32, 25]] as $code => [$regular, $offer]) {
            $product->markets()->create(['country_code' => $code, 'is_active' => true]);
            $variant->marketPrices()->create(['country_code' => $code, 'regular_price' => $regular, 'offer_price' => $offer]);
        }

        $this->getJson('/api/storefront/catalogue')->assertOk()->assertJsonCount(2, 'products')
            ->assertJsonPath('currency', 'QAR')->assertJsonPath('products.0.price', 20)
            ->assertJsonPath('products.0.variants.0.compareAt', null);

        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'AE');
        $this->getJson('/api/storefront/catalogue')->assertOk()->assertJsonCount(1, 'products')
            ->assertJsonPath('currency', 'AED')->assertJsonPath('products.0.price', 25)
            ->assertJsonPath('products.0.variants.0.compareAt', 32);
        $this->getJson('/api/storefront/catalogue/options/products')->assertOk()->assertJsonCount(1, 'items');
        $this->getJson("/api/storefront/products/{$onlyQatar->id}/variants")->assertNotFound();
        $this->get("/discover/products/{$onlyQatar->id}")->assertNotFound();

        $this->get("/discover/products/{$product->id}")->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('product-details')->where('product.currency', 'AED')->where('product.variants.0.price', 25)
            ->where('product.variants.0.compareAt', 32)->where('delivery', null));
        $this->from("/discover/products/{$onlyQatar->id}")->put('/storefront/country', ['shopping_country' => 'AE'])
            ->assertRedirect('/products');
    }

    public function test_admin_can_set_valid_prices_and_toggle_only_one_country(): void
    {
        $product = $this->product();
        $variant = $product->variants()->firstOrFail();
        $path = "/admin/products/{$product->id}/markets";
        $this->get($path)->assertRedirect(route('admin.login'));
        $this->actingAs(Admin::create(['name' => 'Catalogue Admin', 'email' => 'market@example.test', 'password' => 'test-password', 'is_active' => true]), 'admin');

        $row = ['variantId' => $variant->id, 'regularPrice' => '19.90', 'offerPrice' => '17.50'];
        $this->putJson("{$path}/AE", ['active' => true, 'prices' => [$row]])
            ->assertUnprocessable()->assertJsonValidationErrors('warehouse');
        $this->selectWarehouse('AE');
        $this->putJson("{$path}/AE", ['active' => true, 'prices' => [[...$row, 'offerPrice' => '20']]])
            ->assertUnprocessable()->assertJsonValidationErrors('prices.0.offerPrice');
        $this->putJson("{$path}/AE", ['active' => true, 'prices' => [[...$row, 'regularPrice' => '19.999']]])
            ->assertUnprocessable()->assertJsonValidationErrors('prices.0.regularPrice');
        $this->put("{$path}/AE", ['active' => true, 'prices' => [$row]])->assertRedirect($path);
        $this->get("{$path}?country=QA")->assertInertia(fn (Assert $page) => $page->where('country.code', 'AE'));
        $this->selectWarehouse('QA');
        $this->put("{$path}/QA", ['active' => true, 'prices' => [[...$row, 'regularPrice' => '21', 'offerPrice' => null]]])->assertRedirect();
        $this->selectWarehouse('AE');
        $this->put("{$path}/AE", ['active' => false, 'prices' => [$row]])->assertRedirect();
        $this->assertDatabaseHas('product_markets', ['product_id' => $product->id, 'country_code' => 'QA', 'is_active' => true]);
        $this->assertDatabaseHas('product_markets', ['product_id' => $product->id, 'country_code' => 'AE', 'is_active' => false]);
        $this->assertEquals(17.50, $variant->marketPrices()->where('country_code', 'AE')->firstOrFail()->offer_price);

        $this->put("{$path}/AE", ['active' => true, 'prices' => [[...$row, 'regularPrice' => '', 'offerPrice' => '']]])->assertRedirect();
        $this->assertDatabaseMissing('variant_market_prices', ['product_variant_id' => $variant->id, 'country_code' => 'AE']);
    }

    public function test_admin_saves_country_prices_in_the_product_and_variant_forms(): void
    {
        $this->actingAs(Admin::create(['name' => 'Pricing Admin', 'email' => 'pricing@example.test', 'password' => 'test-password', 'is_active' => true]), 'admin');
        Country::create(['code' => 'OM', 'currency_code' => 'OMR', 'is_active' => false]);
        $catalogueProduct = $this->product();
        $row = ['sku' => 'MA-PRICE-FORM', 'name' => 'Box', 'price' => '0'];
        $form = ['brand_id' => $catalogueProduct->brand_id, 'category_id' => $catalogueProduct->category_id, 'name' => 'New Chocolates'];
        $qatar = ['currency' => 'QAR', 'regular_price' => '21.25', 'offer_price' => '19'];
        $uae = ['currency' => 'AED', 'regular_price' => '25', 'offer_price' => ''];
        $oman = ['currency' => 'OMR', 'regular_price' => '2.345', 'offer_price' => '1.875'];
        $this->post('/admin/products', [...$form, 'variants' => [[...$row, 'market_prices' => ['QA' => $qatar, 'AE' => $uae, 'OM' => $oman]]]])
            ->assertRedirect()->assertSessionHasNoErrors();

        $product = Product::query()->where('slug', 'new-chocolates')->sole();
        $variant = $product->variants()->sole();
        $this->assertEquals('19.000', $variant->marketPrices()->where('country_code', 'QA')->sole()->offer_price);
        $this->assertEquals('2.345', $variant->marketPrices()->where('country_code', 'OM')->sole()->regular_price);
        $this->assertFalse($product->markets()->exists());

        $path = "/admin/products/{$product->id}";
        $this->get('/admin/products')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('pricingCountries', 3)->has('products.data.0.variants.0.market_prices', 3));
        $this->get($path)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('pricingCountries', 3)->has('product.variants.0.market_prices', 3));

        $product->markets()->create(['country_code' => 'AE', 'is_active' => false]);
        $savedRow = [...$row, 'id' => $variant->id];
        $this->put($path, [...$form, 'variants' => [[...$savedRow, 'market_prices' => ['AE' => [...$uae, 'regular_price' => '28.75']]]]])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->assertFalse($product->markets()->where('country_code', 'AE')->sole()->is_active);
        $this->assertEquals('19.000', $variant->marketPrices()->where('country_code', 'QA')->sole()->offer_price);

        $this->put("{$path}/variants", ['variants' => [[...$savedRow, 'market_prices' => ['QA' => [...$qatar, 'regular_price' => '', 'offer_price' => '']]]]])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->assertFalse($variant->marketPrices()->where('country_code', 'QA')->exists());
        $this->assertEquals('28.750', $variant->marketPrices()->where('country_code', 'AE')->sole()->regular_price);

        $this->post("{$path}/variants", [
            ...$row, 'sku' => 'MA-PRICE-FORM-2', 'is_active' => true, 'is_default' => false,
            'market_prices' => ['AE' => $uae, 'QA' => ['currency' => 'QAR', 'regular_price' => '', 'offer_price' => '']],
        ])->assertRedirect($path)->assertSessionHasNoErrors();
        $added = $product->variants()->where('sku', 'MA-PRICE-FORM-2')->sole();
        $this->assertSame('AE', $added->marketPrices()->sole()->country_code);
    }

    public function test_inline_prices_reject_the_wrong_currency_precision_and_offer(): void
    {
        $this->actingAs(Admin::create(['name' => 'Pricing Admin', 'email' => 'pricing@example.test', 'password' => 'test-password', 'is_active' => true]), 'admin');
        $product = $this->product();
        $variant = $product->variants()->sole();
        $row = ['id' => $variant->id, 'sku' => $variant->sku, 'name' => 'Changed name', 'price' => '0'];
        $path = "/admin/products/{$product->id}/variants";
        $this->putJson($path, ['variants' => [[...$row, 'market_prices' => [
            'QA' => ['currency' => 'USD', 'regular_price' => '21.555', 'offer_price' => '22'],
            'AE' => ['currency' => 'AED', 'regular_price' => '', 'offer_price' => '5'],
        ]]]])->assertUnprocessable()->assertJsonValidationErrors([
            'variants.0.market_prices.QA.currency',
            'variants.0.market_prices.QA.regular_price',
            'variants.0.market_prices.QA.offer_price',
            'variants.0.market_prices.AE.regular_price',
        ]);
        $this->assertSame('100 g', $variant->fresh()->name);
        $this->assertDatabaseCount('variant_market_prices', 0);
    }

    public function test_checkout_quotes_the_qatar_offer_and_rejects_an_ineligible_market(): void
    {
        Country::findOrFail('QA')->update(['cash_on_delivery_enabled' => true]);
        $product = $this->product();
        $variant = $product->variants()->firstOrFail();
        $product->markets()->create(['country_code' => 'QA', 'is_active' => true]);
        $variant->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 18, 'offer_price' => 14]);
        $warehouse = Warehouse::query()->where('country_code', 'QA')->firstOrFail();
        $variant->batches()->create(['warehouse_id' => $warehouse->id, 'batch_number' => 'QA-01', 'quantity' => 10, 'expires_at' => today()->addMonth()]);
        $items = ['items' => [['variantId' => $variant->id, 'quantity' => 2]]];

        $this->actingAs(User::factory()->create())->post('/checkout', $items)->assertRedirect(route('checkout.show'));
        $this->get('/checkout')->assertOk()->assertInertia(fn (Assert $page) => $page->where('subtotal', 28000));
        $this->withCookie(ShoppingCountry::COOKIE, 'AE')->withCredentials()->postJson('/checkout', $items)
            ->assertUnprocessable()->assertJsonValidationErrors('items');
    }

    public function test_a_new_country_can_launch_with_its_own_prices_and_stock(): void
    {
        $admin = Admin::create(['name' => 'Country Admin', 'email' => 'country-market@example.test', 'password' => 'test-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin');
        $form = ['code' => 'OM', 'currency_code' => 'OMR', 'warehouse_name' => 'Oman warehouse', 'is_active' => false];
        $this->post('/admin/countries', $form)->assertRedirect('/admin/countries');

        $product = $this->product();
        $variant = $product->variants()->sole();
        $onlyQatar = $this->product('Qatar-only Chocolate');
        $qatarVariant = $onlyQatar->variants()->sole();
        foreach ([$product, $onlyQatar] as $qatarProduct) {
            $qatarProduct->markets()->create(['country_code' => 'QA', 'is_active' => true]);
            $qatarProduct->variants()->sole()->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 30]);
        }

        $collection = Collection::create(['type' => 'product', 'slug' => 'chocolates', 'name' => 'Chocolates']);
        $collection->products()->attach([$product->id, $onlyQatar->id]);
        $this->selectWarehouse('OM');
        $this->put("/admin/products/{$product->id}/markets/OM", [
            'active' => true,
            'prices' => [['variantId' => $variant->id, 'regularPrice' => '2.345', 'offerPrice' => '1.235']],
        ])->assertRedirect();

        $this->put('/admin/countries/OM', [...$form, 'is_active' => true])->assertRedirect('/admin/countries');
        $this->putJson('/admin/countries/OM', [...$form, 'currency_code' => 'USD'])
            ->assertUnprocessable()->assertJsonValidationErrors('currency_code');
        $this->assertDatabaseHas('countries', ['code' => 'OM', 'currency_code' => 'OMR', 'is_active' => true]);

        $oman = Warehouse::query()->where('country_code', 'OM')->firstOrFail();
        foreach ([$variant, $qatarVariant] as $candidate) {
            $candidate->batches()->create([
                'warehouse_id' => $oman->id, 'batch_number' => 'OM-01', 'quantity' => 5, 'expires_at' => today()->addMonth(),
            ]);
        }

        $shop = '/products?collection=chocolates';
        $discovery = "/discover/collections/{$collection->id}";
        $this->from($shop.'&page=2')->put('/storefront/country', ['shopping_country' => 'OM'])
            ->assertRedirect($shop)->assertCookie(ShoppingCountry::COOKIE, 'OM');
        $this->from($discovery.'?page=2')->put('/storefront/country', ['shopping_country' => 'OM'])
            ->assertRedirect($discovery);

        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'OM')->getJson('/api/storefront/catalogue')
            ->assertOk()
            ->assertJsonPath('collections.0.productIds', ['catalogue:'.$product->id])
            ->assertJsonPath('products.0.currency', 'OMR')
            ->assertJsonPath('products.0.variants.0.price', 1.235);
        $this->get($discovery)->assertOk()->assertInertia(fn (Assert $page) => $page->where('members.total', 1));
        $this->get("/discover/products/{$onlyQatar->id}")->assertNotFound();
        $this->postJson('/storefront/bag/quote', ['items' => [
            ['productId' => $product->id, 'variantId' => $variant->id],
            ['productId' => $onlyQatar->id, 'variantId' => $qatarVariant->id],
        ]])->assertOk()->assertJsonPath('currency', 'OMR')
            ->assertJsonPath('lines.0.unitAmount', 1235)->assertJsonPath('lines.0.availableQuantity', 5)
            ->assertJsonPath('lines.1', null);

        Country::findOrFail('OM')->update(['delivery_enabled' => true, 'delivery_fee' => 3, 'cash_on_delivery_enabled' => true]);
        $this->actingAs(User::factory()->create(), 'web')->post('/checkout', [
            'items' => [['variantId' => $variant->id, 'quantity' => 2]],
        ])->assertRedirect('/checkout');
        $this->get('/checkout')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('currency', 'OMR')->where('subtotal', 2470));
    }

    public function test_offers_follow_the_selected_warehouse_for_lists_choices_and_saves(): void
    {
        $this->actingAs(Admin::create(['name' => 'Offers Admin', 'email' => 'offers@example.test', 'password' => 'test-password', 'is_active' => true]), 'admin');
        $variant = $this->product()->variants()->sole();
        $local = $this->product('Local Chocolate')->variants()->sole();
        $variant->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 20, 'offer_price' => 15]);
        $variant->marketPrices()->create(['country_code' => 'AE', 'regular_price' => 25]);
        $local->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 12]);
        $code = ['code' => 'TREAT', 'type' => 'percent', 'value' => 10, 'is_active' => true];
        $offer = ['variant' => $variant->id, 'offer_price' => 18];

        $this->get('/admin/offers?country=AE')->assertInertia(fn (Assert $page) => $page
            ->where('country.code', 'QA')->has('offers.data', 1)->missing('countries'));
        $this->getJson('/admin/options/offer-variants?country=AE')->assertJsonCount(2, 'items');
        $this->putJson('/admin/offers/AE/discount', $code)->assertUnprocessable()->assertJsonValidationErrors('warehouse');
        $this->putJson('/admin/offers/AE/product', $offer)->assertUnprocessable()->assertJsonValidationErrors('warehouse');

        $this->from('/admin/offers?country=QA&codes_page=2&offers_page=3')->put('/admin/warehouse-preference', [
            'warehouse_id' => Warehouse::where('country_code', 'AE')->sole()->id,
        ])->assertRedirect('/admin/offers');
        $this->get('/admin/offers')->assertInertia(fn (Assert $page) => $page
            ->where('country.code', 'AE')->has('offers.data', 0));
        $this->getJson('/admin/options/offer-variants')->assertJsonCount(1, 'items')->assertJsonPath('items.0.value', (string) $variant->id);
        $this->from('/admin/offers')->put('/admin/offers/AE/discount', $code)->assertRedirect('/admin/offers');
        $this->from('/admin/offers')->put('/admin/offers/AE/product', $offer)->assertRedirect('/admin/offers');
        $this->get('/admin/offers')->assertInertia(fn (Assert $page) => $page
            ->where('discounts.data.0.code', 'TREAT')->where('offers.data.0.offer_price', '18.000'));
        $this->assertDatabaseMissing('discount_codes', ['country_code' => 'QA', 'code' => 'TREAT']);
        $this->assertDatabaseHas('variant_market_prices', ['product_variant_id' => $variant->id, 'country_code' => 'QA', 'offer_price' => 15]);
    }

    private function selectWarehouse(string $country): void
    {
        $this->put('/admin/warehouse-preference', ['warehouse_id' => Warehouse::where('country_code', $country)->sole()->id])->assertRedirect();
    }

    private function product(string $name = 'First Chocolate'): Product
    {
        $brand = Brand::firstOrCreate(['slug' => 'chocolate-brand'], ['name' => 'Chocolate Brand']);
        $category = Category::firstOrCreate(['slug' => 'chocolates'], ['name' => 'Chocolates']);
        $product = Product::create(['name' => $name, 'slug' => str($name)->slug()->toString(), 'brand_id' => $brand->id, 'category_id' => $category->id]);
        $product->variants()->create(['sku' => 'MA-'.strtoupper(str($name)->slug()->toString()), 'name' => '100 g', 'price' => 99]);

        return $product;
    }
}
