<?php

namespace Tests\Feature;

use App\Checkout\CheckoutReservations;
use App\Checkout\DemoCheckoutPayment;
use App\Constants\PaymentStatus;
use App\Inventory\StockLevels;
use App\Models\Admin;
use App\Models\Batch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\CheckoutReservation;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\User;
use App\Models\Warehouse;
use App\Orders\OrderResolution;
use App\Support\ShoppingCountry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class WarehouseInventoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_stock_display_and_expiring_holds_are_warehouse_specific(): void
    {
        $this->travelTo(today()->addHours(10));
        $variant = $this->variant();
        $qa = $this->warehouse('QA');
        $ae = $this->warehouse('AE');
        $this->batch($variant, $qa, 'Same lot', 3, today()->toDateString());
        $this->batch($variant, $ae, 'Same lot', 2, today()->addDays(3)->toDateString());
        $this->batch($variant, $qa, 'Expired', 20, today()->subDay()->toDateString());
        $this->batch($variant, $qa, 'Missing expiry', 20, null);

        $reservations = app(CheckoutReservations::class);
        $first = User::factory()->create();
        $second = User::factory()->create();
        $held = $reservations->reserve($first, 'hold-qa', $this->items($variant, 3), 'QA');
        $this->assertSame($qa->id, $held->warehouse_id);
        $this->assertNull($reservations->reserve($second, 'unavailable-qa', $this->items($variant, 1), 'QA'));
        $this->assertNotNull($reservations->reserve($second, 'hold-ae', $this->items($variant, 1), 'AE'));

        $path = "/discover/products/{$variant->product_id}";
        $this->get($path)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where("variantDetails.{$variant->id}.stock", 0));
        $this->withCookie(ShoppingCountry::COOKIE, 'AE')->get($path)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where("variantDetails.{$variant->id}.stock", 1));

        $this->travel(CheckoutReservations::HOLD_MINUTES + 1)->minutes();
        $this->assertNotNull($reservations->reserve($second, 'expired-qa-replaced', $this->items($variant, 3), 'QA'));
        $this->assertSame(2, $reservations->expireUnpaid());
        $this->assertSame(CheckoutReservation::EXPIRED, $held->fresh()->status);
    }

    public function test_a_batch_expiry_uses_its_warehouses_local_date(): void
    {
        $this->travelTo(today('Asia/Qatar')->setTime(23, 30));
        $variant = $this->variant();
        $qa = $this->warehouse('QA');
        $ae = $this->warehouse('AE');
        $expiry = $qa->stockDate();
        $this->batch($variant, $qa, 'Gulf lot', 3, $expiry);
        $this->batch($variant, $ae, 'Gulf lot', 3, $expiry);

        $this->assertSame(3, app(StockLevels::class)->physicalQuantity($variant, $qa));
        $this->assertSame(0, app(StockLevels::class)->physicalQuantity($variant, $ae));
    }

    public function test_payment_allocates_earliest_valid_lots_and_cancellation_preserves_expiry(): void
    {
        $this->travelTo(today()->addHours(10));
        $variant = $this->variant();
        $qa = $this->warehouse('QA');
        $ae = $this->warehouse('AE');
        $late = $this->batch($variant, $qa, 'QA-late', 10, today()->addDays(10)->toDateString());
        $early = $this->batch($variant, $qa, 'QA-early', 2, today()->toDateString());
        $expired = $this->batch($variant, $qa, 'QA-expired', 8, today()->subDay()->toDateString());
        $other = $this->batch($variant, $ae, 'AE-early', 10, today()->toDateString());
        $customer = User::factory()->create();
        $hold = app(CheckoutReservations::class)->reserve($customer, 'fefo-payment', $this->items($variant, 4), 'QA');

        $payment = app(DemoCheckoutPayment::class);
        $order = $this->startPayment($payment, $hold, $customer, $variant, 4);
        $payment->settle($hold->id);
        $payment->settle($hold->id);

        $allocated = $order->items()->firstOrFail()->batch_allocations;
        $this->assertSame(PaymentStatus::TEST_PAID, $order->fresh()->payment_status);
        $this->assertSame($qa->id, $order->warehouse_id);
        $this->assertSame([$early->id, $late->id], array_column($allocated, 'batch_id'));
        $this->assertSame(['QA-early', 'QA-late'], array_column($allocated, 'batch_number'));
        $this->assertSame([$qa->id, $qa->id], array_column($allocated, 'warehouse_id'));
        $this->assertSame([2, 2], array_column($allocated, 'quantity'));
        $this->assertSame(0, $early->fresh()->quantity);
        $this->assertSame(8, $late->fresh()->quantity);
        $this->assertSame(8, $expired->fresh()->quantity);
        $this->assertSame(10, $other->fresh()->quantity);

        $this->travel(1)->days();
        $admin = $this->admin();
        $resolution = app(OrderResolution::class);
        $resolution->cancel($order, $admin, 'Cancelled before dispatch');
        $resolution->cancel($order, $admin, 'Duplicate cancellation');

        $this->assertSame(2, $early->fresh()->quantity);
        $this->assertSame(10, $late->fresh()->quantity);
        $this->assertSame(10, app(StockLevels::class)->physicalQuantity($variant, $qa));
        $this->assertSame(CheckoutReservation::RELEASED, $hold->fresh()->status);
        $this->assertSame($allocated, $order->items()->firstOrFail()->batch_allocations);
    }

    public function test_payment_fails_cleanly_when_stock_expires_between_hold_and_settlement(): void
    {
        $this->travelTo(today('Asia/Qatar')->addHours(23)->addMinutes(59));
        $variant = $this->variant();
        $qa = $this->warehouse('QA');
        $batch = $this->batch($variant, $qa, 'Short-dated', 2, $qa->stockDate());
        $customer = User::factory()->create();
        $hold = app(CheckoutReservations::class)->reserve($customer, 'expiry-payment', $this->items($variant, 2), 'QA');
        $payment = app(DemoCheckoutPayment::class);
        $order = $this->startPayment($payment, $hold, $customer, $variant, 2);

        $this->travel(1)->minutes();
        $payment->settle($hold->id);

        $this->assertSame(PaymentStatus::FAILED, $order->fresh()->payment_status);
        $this->assertSame(CheckoutReservation::FAILED, $hold->fresh()->status);
        $this->assertSame('stock_unavailable', $order->transactions()->firstOrFail()->payload['reason']);
        $this->assertSame(2, $batch->fresh()->quantity);
        $this->assertSame(0, CheckoutReservations::reservedQuantity($variant->id, $qa->id));
    }

    public function test_admin_can_manage_batches_and_thresholds_without_removing_active_holds(): void
    {
        $this->travelTo(today()->addHours(10));
        $variant = $this->variant();
        $qa = $this->warehouse('QA');
        $ae = $this->warehouse('AE');
        $this->actingAs($admin = $this->admin(), 'admin');
        $payload = ['product_variant_id' => $variant->id, 'warehouse_id' => $qa->id, 'batch_number' => 'LOT-001', 'quantity' => 8];

        $this->postJson('/admin/inventory/batches', $payload)->assertUnprocessable()->assertJsonValidationErrors('expires_at');
        $payload['expires_at'] = today()->toDateString();
        $this->post('/admin/inventory/batches', $payload)->assertRedirect();
        $this->post('/admin/inventory/batches', [...$payload, 'warehouse_id' => $ae->id])->assertRedirect();
        $this->postJson('/admin/inventory/batches', $payload)->assertUnprocessable()->assertJsonValidationErrors('batch_number');

        $qaStock = $variant->stocks()->where('warehouse_id', $qa->id)->firstOrFail();
        $batch = $variant->batches()->where('warehouse_id', $qa->id)->firstOrFail();
        app(CheckoutReservations::class)->reserve(User::factory()->create(), 'protect-reduction', $this->items($variant, 7), 'QA');
        $this->putJson("/admin/inventory/batches/{$batch->id}", [...$payload, 'quantity' => 6])
            ->assertUnprocessable()->assertJsonValidationErrors('quantity');
        $this->deleteJson("/admin/inventory/batches/{$batch->id}")->assertUnprocessable()->assertJsonValidationErrors('quantity');
        $this->put("/admin/inventory/stocks/{$qaStock->id}", ['quantity' => 500, 'low_stock_threshold' => 6])->assertRedirect();

        $this->assertSame(8, $qaStock->fresh()->quantity);
        $this->assertSame(6, $qaStock->fresh()->low_stock_threshold);
        $this->assertSame(5, $variant->stocks()->where('warehouse_id', $ae->id)->firstOrFail()->low_stock_threshold);
        $this->put('/admin/warehouse-preference', ['warehouse_id' => $ae->id])->assertStatus(303);
        $this->get("/admin/products/{$variant->product_id}")->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('warehouseId', (string) $ae->id)->where('product.variants.0.batches.0.warehouse_id', $ae->id));
        $this->get('/admin/options/batches?variant='.$variant->id.'&warehouse='.$ae->id)->assertOk()->assertJsonCount(1, 'items');
        $this->put('/admin/warehouse-preference', ['warehouse_id' => $qa->id])->assertStatus(303);
        $this->get('/admin/inventory')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('stocks.data.0.sellable_quantity', 8)->where('batches.data.0.warehouse_id', $qa->id));

        $this->travel(1)->days();
        $this->artisan('inventory:refresh-expired')->assertSuccessful();
        $this->assertStringContainsString($qa->name, (string) $admin->notifications()->where('type', 'low_stock')->get()
            ->first(fn ($notification) => str_contains($notification->data['body'], $qa->name))?->data['body']);
        $this->get('/admin/inventory?filter=low_stock')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('stocks.data.0.sellable_quantity', 0));
    }

    public function test_warehouse_preference_is_saved_for_the_signed_in_admin(): void
    {
        $qa = $this->warehouse('QA');
        $ae = $this->warehouse('AE');
        $variant = $this->variant();
        $this->batch($variant, $qa, 'QA-LOT', 8, now()->addMonth()->toDateString());
        $this->batch($variant, $ae, 'AE-LOT', 3, now()->addMonth()->toDateString());
        app(StockLevels::class)->sync($variant, $qa);
        app(StockLevels::class)->sync($variant, $ae);
        $admin = $this->admin();
        $other = Admin::create(['name' => 'Other Admin', 'email' => 'other@example.test', 'password' => 'test-password', 'is_active' => true]);

        $this->actingAs($admin, 'admin')->get('/admin/inventory')->assertInertia(fn (Assert $page) => $page
            ->where('adminWarehouse.value', (string) $qa->id));
        $this->from('/admin/inventory?filter=expiring&batches_page=3')->put('/admin/warehouse-preference', ['warehouse_id' => $ae->id])
            ->assertStatus(303)->assertRedirect('/admin/inventory?filter=expiring');
        $this->putJson('/admin/warehouse-preference', ['warehouse_id' => PHP_INT_MAX])
            ->assertUnprocessable()->assertJsonValidationErrors('warehouse_id');

        $this->assertSame($ae->id, $admin->fresh()->preferred_warehouse_id);
        $this->actingAs($admin->fresh(), 'admin')->get('/admin')->assertInertia(fn (Assert $page) => $page
            ->where('adminWarehouse.value', (string) $ae->id)->where('stats.totalStockUnits', 3));
        $this->get("/admin/products/{$variant->product_id}/variants/{$variant->id}/batches")->assertInertia(fn (Assert $page) => $page
            ->where('warehouse.id', $ae->id)->where('batches.data.0.batch_number', 'AE-LOT'));
        $this->post('/admin/logout')->assertRedirect(route('admin.login'));
        $this->actingAs($other, 'admin')->get('/admin/inventory')->assertInertia(fn (Assert $page) => $page
            ->where('adminWarehouse.value', (string) $qa->id)->where('stocks.data.0.sellable_quantity', 8));
    }

    private function variant(): ProductVariant
    {
        $brand = Brand::create(['name' => 'Warehouse Test', 'slug' => 'warehouse-test']);
        $category = Category::create(['name' => 'Chocolate', 'slug' => 'chocolate']);
        $product = Product::create([
            'name' => 'Warehouse Chocolate', 'slug' => 'warehouse-chocolate', 'brand_id' => $brand->id,
            'category_id' => $category->id, 'is_active' => true,
        ]);
        $variant = $product->variants()->create(['sku' => 'MA-WAREHOUSE', 'name' => 'Single piece', 'price' => 0, 'is_active' => true]);
        foreach (['QA', 'AE'] as $code) {
            $product->markets()->create(['country_code' => $code, 'is_active' => true]);
            $variant->marketPrices()->create(['country_code' => $code, 'regular_price' => 10]);
        }

        return $variant;
    }

    private function batch(ProductVariant $variant, Warehouse $warehouse, string $name, int $quantity, ?string $expiry): Batch
    {
        return $variant->batches()->create([
            'warehouse_id' => $warehouse->id, 'batch_number' => $name, 'quantity' => $quantity, 'expires_at' => $expiry,
        ]);
    }

    private function warehouse(string $country): Warehouse
    {
        return Warehouse::query()->where('country_code', $country)->firstOrFail();
    }

    private function admin(): Admin
    {
        return Admin::create(['name' => 'Inventory Admin', 'email' => 'inventory@example.test', 'password' => 'test-password', 'is_active' => true]);
    }

    private function items(ProductVariant $variant, int $quantity): Collection
    {
        return collect([['variantId' => $variant->id, 'quantity' => $quantity]]);
    }

    private function startPayment(DemoCheckoutPayment $payment, CheckoutReservation $hold, User $customer, ProductVariant $variant, int $quantity): Order
    {
        $address = $customer->addresses()->create(['country_code' => 'QA', 'city' => 'Doha', 'state' => 'Doha', 'pincode' => '00000', 'recipient_name' => 'Test Customer']);
        $order = DB::transaction(fn () => $payment->start($hold, $customer, ['id' => $address->id], [
            'subtotal' => $quantity * 10000, 'deliveryEstimate' => ['min' => 1, 'max' => 2], 'deliveryAmount' => 0,
            'tax' => null, 'freeDeliveryThreshold' => null, 'total' => $quantity * 10000,
            'items' => [[
                'variantId' => $variant->id, 'productName' => $variant->product->name, 'variantName' => $variant->name,
                'sku' => $variant->sku, 'quantity' => $quantity, 'price' => 10, 'unitAmount' => 10000,
            ]],
        ]));
        $hold->update(['verified_at' => now(), 'payment_due_at' => now()]);

        return $order;
    }
}
