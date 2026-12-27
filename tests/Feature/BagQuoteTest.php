<?php

namespace Tests\Feature;

use App\Checkout\CheckoutReservations;
use App\Models\Brand;
use App\Models\Category;
use App\Models\CheckoutReservation;
use App\Models\Country;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\ShoppingCountry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class BagQuoteTest extends TestCase
{
    use RefreshDatabase;

    public function test_country_quotes_use_live_offers_and_the_selected_warehouses_sellable_stock(): void
    {
        Country::findOrFail('QA')->update(['cash_on_delivery_enabled' => true]);
        $this->travelTo(today()->addHours(10));
        $shared = $this->variant('MA-SHARED', bothCountries: true);
        $qatarOnly = $this->variant('MA-QATAR');
        $this->stock($shared, 'QA', 6);
        $this->stock($shared, 'AE', 2);
        $this->stock($shared, 'AE', 10, expired: true);
        $this->stock($qatarOnly, 'QA', 5);
        $customer = User::factory()->create();
        app(CheckoutReservations::class)->reserve($customer, 'ae-existing', collect([
            ['variantId' => $shared->id, 'quantity' => 1],
        ]), 'AE');

        $items = ['items' => [
            ['productId' => $shared->product_id, 'variantId' => $shared->id],
            ['productId' => $qatarOnly->product_id, 'variantId' => $qatarOnly->id],
            ['productId' => $shared->product_id, 'variantId' => $qatarOnly->id],
            ['productId' => $shared->product_id],
        ]];

        $this->postJson('/storefront/bag/quote', $items)->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('countryCode', 'QA')->assertJsonPath('currency', 'QAR')
            ->assertJsonPath('canCheckout', true)
            ->assertJsonPath('lines.0.unitAmount', 18000)->assertJsonPath('lines.0.regularAmount', null)
            ->assertJsonPath('lines.0.availableQuantity', 6)->assertJsonPath('lines.1.availableQuantity', 5)
            ->assertJsonPath('lines.2', null)->assertJsonPath('lines.3.variantId', $shared->id);

        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'AE')
            ->postJson('/storefront/bag/quote', $items)->assertOk()
            ->assertJsonPath('countryCode', 'AE')->assertJsonPath('currency', 'AED')
            ->assertJsonPath('canCheckout', false)
            ->assertJsonPath('lines.0.unitAmount', 24000)->assertJsonPath('lines.0.regularAmount', 30000)
            ->assertJsonPath('lines.0.availableQuantity', 1)
            ->assertJsonPath('lines.1', null)->assertJsonPath('lines.2', null)
            ->assertJsonPath('lines.3.variantId', $shared->id);
    }

    public function test_catalogue_card_offers_include_market_prices_and_variant_availability(): void
    {
        $inStock = $this->variant('MA-CARD-STOCK', bothCountries: true);
        $outOfStock = $inStock->product->variants()->create(['sku' => 'MA-CARD-SOLD', 'name' => 'Carton', 'price' => 1]);
        $outOfStock->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 40]);
        $this->stock($inStock, 'QA', 5);

        $this->getJson('/api/storefront/catalogue')->assertOk()
            ->assertJsonPath('currency', 'QAR')
            ->assertJsonCount(2, 'products.0.variants')
            ->assertJsonPath('products.0.variants.0.price', 18)
            ->assertJsonPath('products.0.variants.0.available', true)
            ->assertJsonPath('products.0.variants.1.sku', 'MA-CARD-SOLD')
            ->assertJsonPath('products.0.variants.1.price', 40)
            ->assertJsonPath('products.0.variants.1.available', false);

        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'AE')
            ->getJson('/api/storefront/catalogue')->assertOk()
            ->assertJsonPath('currency', 'AED')
            ->assertJsonCount(1, 'products.0.variants')
            ->assertJsonPath('products.0.variants.0.price', 24)
            ->assertJsonPath('products.0.variants.0.available', false);
    }

    public function test_checkout_requires_a_current_bag_price_and_country(): void
    {
        Country::findOrFail('QA')->update(['cash_on_delivery_enabled' => true]);
        $variant = $this->variant('MA-CHANGE');
        $this->stock($variant, 'QA', 4);
        $customer = User::factory()->create();
        $this->actingAs($customer);

        $form = [
            'from_bag' => true,
            'items' => [['variantId' => $variant->id, 'quantity' => 3]],
            'bag_quote' => ['country' => 'QA', 'prices' => [$variant->id => 18000]],
        ];
        $this->postJson('/checkout', ['from_bag' => true, 'items' => $form['items']])
            ->assertUnprocessable()->assertJsonValidationErrors('bag_quote');
        $this->postJson('/checkout', [...$form, 'bag_quote' => [...$form['bag_quote'], 'country' => 'AE']])
            ->assertUnprocessable()->assertJsonValidationErrors('items');
        $variant->marketPrices()->where('country_code', 'QA')->update(['regular_price' => 21]);
        $this->postJson('/checkout', $form)->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->assertDatabaseCount('checkout_reservations', 0);
        $form['bag_quote']['prices'][$variant->id] = 21000;
        $this->post('/checkout', $form)->assertRedirect('/checkout');

        $this->postJson('/storefront/bag/quote', ['items' => [['productId' => $variant->product_id, 'variantId' => $variant->id]]])
            ->assertOk()->assertJsonPath('lines.0.availableQuantity', 4);
        $hold = CheckoutReservation::query()->sole();
        $this->from('/checkout')->putJson('/storefront/country', ['shopping_country' => 'AE'])
            ->assertUnprocessable()->assertJsonValidationErrors('shopping_country');
        $this->assertSame(CheckoutReservation::HELD, $hold->fresh()->status);
        $this->post('/checkout/release', ['order_number' => $hold->token])->assertNoContent();
        $this->from('/products')->put('/storefront/country', ['shopping_country' => 'AE'])
            ->assertRedirect('/products')->assertSessionMissing('checkout');
        $this->assertSame(CheckoutReservation::RELEASED, $hold->fresh()->status);
    }

    public function test_a_signed_in_bag_merges_guest_quantities_once_and_keeps_the_account_lines(): void
    {
        $shared = $this->variant('MA-BAG-SHARED');
        $accountOnly = $this->variant('MA-BAG-ACCOUNT');
        $customer = User::factory()->create();
        $cart = $customer->cart()->create();
        $cart->items()->create(['product_variant_id' => $shared->id, 'quantity' => 4]);
        $cart->items()->create(['product_variant_id' => $accountOnly->id, 'quantity' => 1]);

        $changes = [
            'requestId' => (string) Str::uuid(),
            'changes' => [['productId' => $shared->product_id, 'variantId' => $shared->id, 'quantity' => 2]],
        ];
        $this->postJson('/storefront/account-bag', $changes)->assertUnauthorized();

        $this->actingAs($customer);
        $this->postJson('/storefront/account-bag', $changes)->assertOk()
            ->assertJsonCount(2, 'items')->assertJsonPath('items.0.quantity', 6)->assertJsonPath('items.1.quantity', 1);
        $this->postJson('/storefront/account-bag', $changes)->assertOk()->assertJsonPath('items.0.quantity', 6);
        $this->postJson('/storefront/account-bag', [
            'requestId' => (string) Str::uuid(),
            'changes' => [['productId' => $shared->product_id, 'variantId' => $shared->id, 'quantity' => -6]],
        ])->assertOk()->assertJsonCount(1, 'items')->assertJsonPath('items.0.variantId', $accountOnly->id);
        $this->getJson('/storefront/account-bag')->assertOk()->assertJsonCount(1, 'items');
    }

    private function variant(string $sku, bool $bothCountries = false): ProductVariant
    {
        $brand = Brand::firstOrCreate(['slug' => 'bag-fixtures'], ['name' => 'Bag Fixtures']);
        $category = Category::firstOrCreate(['slug' => 'bag-chocolates'], ['name' => 'Chocolates']);
        $product = Product::create([
            'name' => $sku, 'slug' => str($sku)->lower()->toString(), 'brand_id' => $brand->id, 'category_id' => $category->id,
        ]);
        $variant = $product->variants()->create(['sku' => $sku, 'name' => 'Single piece', 'price' => 99, 'is_default' => true]);

        foreach ($bothCountries ? ['QA', 'AE'] : ['QA'] as $country) {
            $product->markets()->create(['country_code' => $country, 'is_active' => true]);
            $variant->marketPrices()->create([
                'country_code' => $country, 'regular_price' => $country === 'QA' ? 18 : 30,
                'offer_price' => $country === 'QA' ? null : 24,
            ]);
        }

        return $variant;
    }

    private function stock(ProductVariant $variant, string $country, int $quantity, bool $expired = false): void
    {
        $warehouse = Warehouse::query()->where('country_code', $country)->firstOrFail();
        $variant->batches()->create([
            'warehouse_id' => $warehouse->id, 'batch_number' => $expired ? 'Expired' : 'Fresh', 'quantity' => $quantity,
            'expires_at' => $expired ? today()->subDays(2) : today()->addWeek(),
        ]);
    }
}
