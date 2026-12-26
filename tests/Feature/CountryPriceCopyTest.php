<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Country;
use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CountryPriceCopyTest extends TestCase
{
    use RefreshDatabase;

    public function test_country_creation_can_copy_reviewed_prices_and_offer_amounts(): void
    {
        $this->signInAdmin();
        $sale = $this->variant('SALE', '20.450', '18.333');
        $unpriced = $this->variant('UNPRICED');
        $tiny = $this->variant('TINY', '0.001');
        $closeOffer = $this->variant('CLOSE', '10.002', '10.001', listed: false);
        $source = ['source_country' => 'QA', 'rate' => '0.1005'];
        $country = $this->countryData();

        $preview = $this->postJson('/admin/countries/price-copy/preview', [...$country, ...$source])->assertOk()
            ->assertJsonPath('sourceCurrency', 'QAR')->assertJsonPath('targetCurrency', 'OMR')
            ->assertJsonPath('counts.copy', 2)->assertJsonPath('counts.missing', 1)
            ->assertJsonPath('counts.out_of_range', 1)->assertJsonPath('counts.offerOmitted', 1)
            ->assertJsonFragment(['sku' => 'SALE', 'regular' => '2.055', 'offer' => '1.842'])
            ->assertJsonFragment(['sku' => 'CLOSE', 'regular' => '1.005', 'offerOmitted' => true])
            ->json();

        $this->assertDatabaseMissing('countries', ['code' => 'OM']);
        $this->post('/admin/countries', [...$country, 'price_copy' => [...$source, 'fingerprint' => $preview['fingerprint']]])
            ->assertRedirect('/admin/countries?country=OM');

        $oman = Country::findOrFail('OM');
        $this->assertFalse($oman->is_active);
        $this->assertSame('Oman warehouse', $oman->warehouse->name);
        $this->assertDatabaseHas('variant_market_prices', [
            'product_variant_id' => $sale->id, 'country_code' => 'OM', 'regular_price' => '2.055', 'offer_price' => '1.842',
        ]);
        $this->assertDatabaseHas('variant_market_prices', ['product_variant_id' => $closeOffer->id, 'country_code' => 'OM', 'offer_price' => null]);
        $this->assertDatabaseMissing('variant_market_prices', ['product_variant_id' => $unpriced->id, 'country_code' => 'OM']);
        $this->assertDatabaseMissing('variant_market_prices', ['product_variant_id' => $tiny->id, 'country_code' => 'OM']);
        $this->assertDatabaseHas('product_markets', ['product_id' => $sale->product_id, 'country_code' => 'OM', 'is_active' => true]);
        $this->assertDatabaseHas('product_markets', ['product_id' => $closeOffer->product_id, 'country_code' => 'OM', 'is_active' => false]);
        $this->assertDatabaseCount('batches', 0);
    }

    public function test_copy_only_fills_missing_prices_and_preserves_existing_listing_settings(): void
    {
        $this->signInAdmin();
        $existing = $this->variant('EXISTING', '20', '15');
        $blank = $this->variant('BLANK', '10');
        $country = $this->countryData();
        $source = ['source_country' => 'QA', 'rate' => '0.2'];
        $this->post('/admin/countries', $country)->assertRedirect('/admin/countries');
        $existing->marketPrices()->create(['country_code' => 'OM', 'regular_price' => '3.500']);
        $blank->product->markets()->create(['country_code' => 'OM', 'is_active' => false]);
        $preview = $this->postJson('/admin/countries/price-copy/preview', [...$country, ...$source])->assertOk()
            ->assertJsonPath('counts.existing', 1)->assertJsonPath('counts.copy', 1)->json();

        $this->put('/admin/countries/OM', [...$country, 'price_copy' => [...$source, 'fingerprint' => $preview['fingerprint']]])
            ->assertRedirect('/admin/countries?country=OM');
        $this->assertDatabaseHas('variant_market_prices', [
            'product_variant_id' => $existing->id, 'country_code' => 'OM', 'regular_price' => '3.500', 'offer_price' => null,
        ]);
        $this->assertDatabaseHas('variant_market_prices', ['product_variant_id' => $blank->id, 'country_code' => 'OM', 'regular_price' => '2.000']);
        $this->assertDatabaseHas('product_markets', ['product_id' => $blank->product_id, 'country_code' => 'OM', 'is_active' => false]);
        $this->postJson('/admin/countries/price-copy/preview', [...$country, ...$source])->assertOk()
            ->assertJsonPath('counts.existing', 2)->assertJsonPath('counts.copy', 0);
    }

    public function test_copy_requires_a_valid_rate_and_a_current_preview(): void
    {
        $country = $this->countryData();
        $source = ['source_country' => 'QA', 'rate' => '0.1'];
        $this->postJson('/admin/countries/price-copy/preview', [...$country, ...$source])->assertUnauthorized();
        $this->signInAdmin();
        $variant = $this->variant('PRICE', '20');
        $this->postJson('/admin/countries/price-copy/preview', [...$country, ...$source, 'rate' => '0'])
            ->assertUnprocessable()->assertJsonValidationErrors('rate');
        $this->postJson('/admin/countries/price-copy/preview', [...$country, ...$source, 'code' => 'QA'])
            ->assertUnprocessable()->assertJsonValidationErrors('source_country');
        $this->postJson('/admin/countries', [...$country, 'price_copy' => $source])
            ->assertUnprocessable()->assertJsonValidationErrors('price_copy');

        $preview = $this->postJson('/admin/countries/price-copy/preview', [...$country, ...$source])->assertOk()->json();
        $variant->marketPrices()->where('country_code', 'QA')->update(['regular_price' => 25]);
        $this->postJson('/admin/countries', [...$country, 'price_copy' => [...$source, 'fingerprint' => $preview['fingerprint']]])
            ->assertUnprocessable()->assertJsonValidationErrors('price_copy.fingerprint');

        $this->assertDatabaseMissing('countries', ['code' => 'OM']);
        $this->assertDatabaseMissing('warehouses', ['country_code' => 'OM']);
        $this->assertDatabaseMissing('variant_market_prices', ['country_code' => 'OM']);
    }

    private function signInAdmin(): void
    {
        $this->actingAs(Admin::create([
            'name' => 'Pricing Admin', 'email' => 'copy-prices@example.test', 'password' => 'test-password', 'is_active' => true,
        ]), 'admin');
    }

    private function countryData(): array
    {
        return ['code' => 'OM', 'currency_code' => 'OMR', 'warehouse_name' => 'Oman warehouse', 'is_active' => false];
    }

    private function variant(string $sku, ?string $regular = null, ?string $offer = null, bool $listed = true): ProductVariant
    {
        $brand = Brand::firstOrCreate(['slug' => 'copy-price-brand'], ['name' => 'Copy Price Brand']);
        $category = Category::firstOrCreate(['slug' => 'confectionery'], ['name' => 'Confectionery']);
        $product = Product::create([
            'name' => $sku, 'slug' => strtolower($sku), 'is_active' => true,
            'brand_id' => $brand->id, 'category_id' => $category->id,
        ]);
        $variant = $product->variants()->create(['sku' => $sku, 'name' => 'Pack', 'price' => 0]);
        if ($regular !== null) {
            $variant->marketPrices()->create(['country_code' => 'QA', 'regular_price' => $regular, 'offer_price' => $offer]);
            $product->markets()->create(['country_code' => 'QA', 'is_active' => $listed]);
        }

        return $variant;
    }
}
