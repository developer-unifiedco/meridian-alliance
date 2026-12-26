<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Country;
use App\Support\ShoppingCountry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Tests\TestCase;

class ShoppingCountryTest extends TestCase
{
    use RefreshDatabase;

    public function test_launch_countries_resolve_their_own_currency_and_warehouse(): void
    {
        config(['commerce.default_shopping_country' => 'QA']);

        $this->getJson('/storefront/session')->assertOk()
            ->assertJsonPath('shoppingCountry.current.code', 'QA')
            ->assertJsonPath('shoppingCountry.current.currency', 'QAR')
            ->assertJsonCount(2, 'shoppingCountry.available');

        $this->from('/products')->put('/storefront/country', ['shopping_country' => 'AE'])
            ->assertRedirect('/products')->assertCookie(ShoppingCountry::COOKIE, 'AE');

        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'AE')->getJson('/storefront/session')
            ->assertOk()->assertJsonPath('shoppingCountry.current.currency', 'AED');

        $qatar = ShoppingCountry::fromRequest(Request::create('/products'))->current;
        $uae = ShoppingCountry::fromRequest(Request::create('/products', cookies: [ShoppingCountry::COOKIE => 'AE']))->current;

        $this->assertSame('QA', $qatar->warehouse->country_code);
        $this->assertSame('AE', $uae->warehouse->country_code);
        $this->assertNotSame($qatar->warehouse->id, $uae->warehouse->id);
    }

    public function test_hidden_or_unknown_countries_are_rejected_and_saved_preferences_fall_back(): void
    {
        config(['commerce.default_shopping_country' => 'QA']);
        Country::findOrFail('AE')->update(['is_active' => false]);

        foreach (['AE', 'ZZ'] as $code) {
            $this->putJson('/storefront/country', ['shopping_country' => $code])
                ->assertUnprocessable()->assertJsonValidationErrors('shopping_country');
        }

        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'AE')->getJson('/storefront/session')->assertOk()
            ->assertJsonPath('shoppingCountry.current.code', 'QA')
            ->assertJsonCount(1, 'shoppingCountry.available');

        Country::findOrFail('QA')->update(['is_active' => false]);
        $this->getJson('/storefront/session')->assertOk()->assertJsonPath('shoppingCountry.current', null);
    }

    public function test_admin_can_add_a_country_and_edit_its_warehouse(): void
    {
        $admin = Admin::create(['name' => 'Catalogue Admin', 'email' => 'catalogue@example.test', 'password' => 'test-password', 'is_active' => true]);
        $form = ['code' => 'OM', 'currency_code' => 'OMR', 'warehouse_name' => 'Oman warehouse', 'is_active' => false];

        $this->post('/admin/countries', $form)->assertRedirect(route('admin.login'));

        $this->actingAs($admin, 'admin')->postJson('/admin/countries', [...$form, 'is_active' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_active');
        $this->assertDatabaseMissing('countries', ['code' => 'OM']);

        $this->post('/admin/countries', $form)->assertRedirect('/admin/countries');
        $warehouse = Country::findOrFail('OM')->warehouse;

        $this->put('/admin/countries/OM', [...$form, 'warehouse_name' => 'Muscat warehouse'])->assertRedirect('/admin/countries');
        $this->assertSame('Muscat warehouse', $warehouse->fresh()->name);

        $this->putJson('/admin/countries/OM', [...$form, 'is_active' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_active');
        $this->putJson('/storefront/country', ['shopping_country' => 'OM'])
            ->assertUnprocessable()->assertJsonValidationErrors('shopping_country');
        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'OM')->getJson('/storefront/session')->assertOk()
            ->assertJsonPath('shoppingCountry.current.currency', 'QAR')
            ->assertJsonCount(2, 'shoppingCountry.available');

        $this->postJson('/admin/countries', $form)->assertUnprocessable()->assertJsonValidationErrors('code');
        $this->postJson('/admin/countries', [...$form, 'code' => 'BH', 'currency_code' => 'ZZZ'])
            ->assertUnprocessable()->assertJsonValidationErrors('currency_code');
        $this->assertDatabaseMissing('countries', ['code' => 'BH']);
    }
}
