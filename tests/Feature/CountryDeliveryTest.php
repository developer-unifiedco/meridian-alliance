<?php

namespace Tests\Feature;

use App\Constants\OrderStatus;
use App\Constants\PaymentStatus;
use App\Models\Admin;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Country;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\ShoppingCountry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CountryDeliveryTest extends TestCase
{
    use RefreshDatabase;

    public function test_delivery_settings_are_country_specific_and_require_unique_area_keys(): void
    {
        $admin = Admin::create(['name' => 'Delivery Admin', 'email' => 'delivery@example.test', 'password' => 'test-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin');
        $config = [
            'delivery_enabled' => true,
            'delivery_fee' => null,
            'free_delivery_threshold' => '70',
            'delivery_min_days' => 1,
            'delivery_max_days' => 2,
            'areas' => [
                ['match_key' => '05', 'name' => 'Doha central', 'fee' => '12.50'],
                ['match_key' => '5', 'name' => 'Doha duplicate', 'fee' => '9'],
            ],
        ];

        $this->putJson('/admin/delivery-settings/QA', $config)->assertUnprocessable()->assertJsonValidationErrors('areas.1.match_key');
        array_pop($config['areas']);
        $this->put('/admin/delivery-settings/QA', $config)->assertRedirect('/admin/delivery-settings');
        $this->get('/admin/delivery-settings?country=AE')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/delivery-settings')->where('country.currency', 'QAR')
            ->where('settings.areas.0.match_key', '5')->where('settings.areas.0.fee', '12.50'));
        $this->putJson('/admin/delivery-settings/AE', $config)->assertUnprocessable()->assertJsonValidationErrors('warehouse');
        $this->put('/admin/warehouse-preference', ['warehouse_id' => Warehouse::where('country_code', 'AE')->sole()->id])->assertRedirect();
        $this->get('/admin/delivery-settings')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('country.currency', 'AED')->where('settings.delivery_enabled', false)->has('settings.areas', 0));
        $this->putJson('/admin/delivery-settings/AE', [...$config, 'areas' => []])
            ->assertUnprocessable()->assertJsonValidationErrors('delivery_fee');
        $this->assertDatabaseCount('delivery_areas', 1);
    }

    public function test_delivery_toggle_and_coverage_can_be_saved_independently(): void
    {
        $admin = Admin::create(['name' => 'Delivery Admin', 'email' => 'delivery@example.test', 'password' => 'test-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin');
        $uae = Country::findOrFail('AE');
        $this->assertFalse($uae->canDeliver());
        $this->patchJson('/admin/delivery-settings/AE/status', ['delivery_enabled' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('warehouse');
        $this->put('/admin/warehouse-preference', ['warehouse_id' => Warehouse::where('country_code', 'AE')->sole()->id])->assertRedirect();

        $this->patch('/admin/delivery-settings/AE/status', ['delivery_enabled' => true])
            ->assertRedirect('/admin/delivery-settings');
        $this->assertTrue($uae->refresh()->delivery_enabled);
        $this->assertFalse($uae->canDeliver());
        $this->get('/admin/delivery-settings')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('country.code', 'AE')->where('country.enabled', true)->where('country.hasRate', false));

        $details = [
            'coverage' => 'whole',
            'delivery_fee' => 0,
            'free_delivery_enabled' => true,
            'free_delivery_threshold' => 80,
            'delivery_min_days' => 2,
            'delivery_max_days' => 4,
            'areas' => [['name' => 'Marina', 'name_ar' => 'مارينا', 'fee' => 12]],
        ];
        $this->putJson('/admin/delivery-settings/AE', [
            ...$details, 'delivery_fee' => null, 'free_delivery_threshold' => null, 'delivery_max_days' => 1,
        ])->assertUnprocessable()->assertJsonValidationErrors(['delivery_fee', 'free_delivery_threshold', 'delivery_max_days']);
        $this->put('/admin/delivery-settings/AE', $details)->assertRedirect('/admin/delivery-settings');
        $this->assertTrue($uae->refresh()->canDeliver());
        $this->assertSame('0.00', $uae->delivery_fee);
        $this->assertSame('80.00', $uae->free_delivery_threshold);

        $this->patch('/admin/delivery-settings/AE/status', ['delivery_enabled' => false])
            ->assertRedirect('/admin/delivery-settings');
        $this->assertFalse($uae->refresh()->canDeliver());
        $this->assertSame('0.00', $uae->delivery_fee);
        $this->assertSame('Marina', $uae->deliveryAreas()->sole()->name);

        $this->put('/admin/delivery-settings/AE', [...$details, 'coverage' => 'areas', 'free_delivery_enabled' => false])
            ->assertRedirect('/admin/delivery-settings');
        $this->assertFalse($uae->refresh()->delivery_enabled);
        $this->assertNull($uae->delivery_fee);
        $this->assertNull($uae->free_delivery_threshold);
        $this->assertSame('مارينا', $uae->deliveryAreas()->sole()->name_ar);
    }

    public function test_qatar_zone_overrides_the_standard_fee_and_free_delivery_applies_at_the_threshold(): void
    {
        $country = Country::findOrFail('QA');
        $country->update(['delivery_fee' => 17, 'free_delivery_threshold' => 70]);
        $country->deliveryAreas()->create(['match_key' => '5', 'name' => 'Doha central', 'fee' => 12.50]);
        $variant = $this->variant($country, 35);
        $customer = User::factory()->create();
        $this->actingAs($customer);
        $this->post('/checkout', ['items' => [['variantId' => $variant->id, 'quantity' => 1]]])->assertRedirect('/checkout');
        $this->get('/checkout')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('deliveryAmount', null)->where('total', null)->where('currency', 'QAR'));
        $token = session('checkout.number');
        $fields = [
            'order_number' => $token, 'country_code' => 'QA', 'zone_number' => '005', 'city' => 'Doha',
            'street_number' => '10', 'building_number' => '6', 'recipient_name' => 'Test Customer',
            'phone' => '55551122', 'address_type' => 'Home',
        ];
        $this->post('/checkout/address', $fields)->assertRedirect('/checkout');
        $local = $customer->addresses()->sole();
        $this->get('/checkout')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('deliveryAmount', 12500)->where('deliveryArea', 'Doha central')->where('total', 47500));

        $outside = $customer->addresses()->create([...$local->getAttributes(), 'id' => null, 'zone_number' => '19']);
        $this->post('/checkout/delivery', ['order_number' => $token, 'address_id' => $outside->id, 'confirm' => false])->assertRedirect('/checkout');
        $this->get('/checkout')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('deliveryAmount', 17000)->where('total', 52000));
        $country->update(['delivery_fee' => null]);
        $this->postJson('/checkout/delivery', ['order_number' => $token, 'address_id' => $outside->id, 'confirm' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('address_id');

        $this->post('/checkout', ['items' => [['variantId' => $variant->id, 'quantity' => 2]]])->assertRedirect('/checkout');
        $this->post('/checkout/delivery', ['order_number' => session('checkout.number'), 'address_id' => $local->id, 'confirm' => true])->assertRedirect('/checkout');
        $this->get('/checkout')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('deliveryAmount', 0)->where('total', 70000)->where('deliveryArea', 'Doha central'));
    }

    public function test_uae_checkout_reprices_the_address_and_snapshots_delivery_and_currency_on_order(): void
    {
        $country = Country::findOrFail('AE');
        $country->update([
            'delivery_enabled' => true, 'delivery_fee' => null, 'free_delivery_threshold' => 120,
            'delivery_min_days' => 1, 'delivery_max_days' => 3,
        ]);
        $rate = $country->deliveryAreas()->create(['match_key' => 'marina', 'name' => 'Marina', 'fee' => '14.00']);
        $variant = $this->variant($country, 44);
        $customer = User::factory()->create();
        $this->actingAs($customer)->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'AE');

        $this->postJson('/storefront/bag/quote', ['items' => [['productId' => $variant->product_id, 'variantId' => $variant->id]]])
            ->assertOk()->assertJsonPath('canCheckout', true)->assertJsonPath('currency', 'AED');
        $this->post('/checkout', ['items' => [['variantId' => $variant->id, 'quantity' => 2]]])->assertRedirect('/checkout');
        $token = session('checkout.number');
        $fields = [
            'order_number' => $token, 'country_code' => 'AE', 'city' => 'Dubai', 'state' => 'Dubai',
            'address_line' => 'Test building', 'recipient_name' => 'Test Customer', 'phone' => '+971 50 123 4567', 'address_type' => 'Home',
        ];
        $this->postJson('/checkout/address', $fields)->assertUnprocessable()->assertJsonValidationErrors('delivery_area_key');
        $this->postJson('/checkout/address', [...$fields, 'delivery_area_key' => '__standard'])
            ->assertUnprocessable()->assertJsonValidationErrors('delivery_area_key');
        $this->postJson('/checkout/address', [...$fields, 'phone' => '05012345678', 'delivery_area_key' => 'marina'])
            ->assertUnprocessable()->assertJsonValidationErrors('phone');
        $this->post('/checkout/address', [...$fields, 'delivery_area_key' => 'marina'])->assertRedirect('/checkout');
        $address = $customer->addresses()->sole();
        $address->update(['phone' => '05012345678']);
        $this->postJson('/checkout/delivery', ['order_number' => $token, 'address_id' => $address->id, 'confirm' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('address_id');
        $this->put('/checkout/address/'.$address->id, [...$fields, 'phone' => '050 123 4567', 'delivery_area_key' => 'marina'])
            ->assertRedirect('/checkout');
        $this->post('/checkout/delivery', ['order_number' => $token, 'address_id' => $customer->addresses()->sole()->id, 'confirm' => true])
            ->assertRedirect('/checkout');

        $this->get('/checkout')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('stage', 'card')->where('currency', 'AED')->where('deliveryArea', 'Marina')
            ->where('deliveryAmount', 14000)->where('total', 102000)->where('deliveryEstimate.max', 3));
        $rate->update(['fee' => 18]);
        $payment = ['order_number' => $token, 'subtotal' => 88000, 'delivery_amount' => 14000, 'tax_amount' => 0, 'currency' => 'AED'];
        $this->postJson('/checkout/demo/start', $payment)->assertUnprocessable()->assertJsonValidationErrors('payment');
        $this->assertDatabaseCount('orders', 0);
        $this->post('/checkout/demo/start', [...$payment, 'delivery_amount' => 18000])->assertRedirect('/checkout');

        $order = Order::query()->sole();
        $this->assertSame('AED', $order->currency_code);
        $this->assertSame('18.000', $order->shipping_amount);
        $this->assertSame('106.000', $order->total_amount);
        $this->assertSame('Marina', $order->shipping_address['delivery_area']);
        $this->assertSame(3, $order->delivery_max_days);
        $rate->update(['fee' => 22]);
        $country->update(['delivery_max_days' => 7, 'free_delivery_threshold' => 95]);
        $this->get('/checkout')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('stage', 'otp')->where('deliveryAmount', 18000)->where('total', 106000)
            ->where('freeDeliveryThreshold', '120.00')->where('deliveryEstimate.max', 3)->where('currency', 'AED'));
        $this->get('/my-orders/'.$order->order_number)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('order.currency', 'AED')->where('order.deliveryArea', 'Marina')->where('order.shippingAmount', '18.000'));
    }

    public function test_admin_sales_totals_do_not_add_orders_in_different_currencies(): void
    {
        $user = User::factory()->create();
        foreach (['QAR' => 40, 'AED' => 60] as $currency => $amount) {
            $user->orders()->create([
                'order_number' => 'REPORT-'.$currency, 'currency_code' => $currency,
                'status' => OrderStatus::CONFIRMED, 'payment_status' => PaymentStatus::PAID,
                'subtotal' => $amount, 'shipping_amount' => 0, 'total_amount' => $amount, 'shipping_address' => [],
            ]);
        }

        $admin = Admin::create(['name' => 'Sales Admin', 'email' => 'sales@example.test', 'password' => 'test-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin')->get('/admin')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('sales.currency', 'QAR')->where('sales.paidRevenue', 40));
        $this->get('/admin?currency=AED')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('sales.currency', 'AED')->where('sales.paidRevenue', 60));
    }

    private function variant(Country $country, int $price): ProductVariant
    {
        $brand = Brand::create(['name' => 'Delivery test', 'slug' => 'delivery-test']);
        $category = Category::create(['name' => 'Chocolate', 'slug' => 'chocolate']);
        $product = Product::create(['name' => 'Pralines', 'slug' => 'pralines', 'brand_id' => $brand->id, 'category_id' => $category->id]);
        $variant = $product->variants()->create(['sku' => 'MA-DELIVERY', 'name' => 'Single pack', 'price' => 0]);
        $product->markets()->create(['country_code' => $country->code, 'is_active' => true]);
        $variant->marketPrices()->create(['country_code' => $country->code, 'regular_price' => $price]);
        $variant->batches()->create([
            'warehouse_id' => $country->warehouse->id, 'batch_number' => 'DELIVERY-CHECK', 'quantity' => 10,
            'expires_at' => today()->addMonth(),
        ]);

        return $variant;
    }
}
