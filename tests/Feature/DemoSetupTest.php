<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Country;
use App\Models\ProductVariant;
use App\Models\User;
use App\Support\StorefrontContent;
use App\Support\StorefrontLocale;
use Database\Seeders\MeridianCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class DemoSetupTest extends TestCase
{
    use RefreshDatabase;

    private const string KEY = 'meridian-test-deployment-setup-key';

    private const array ADMIN = [
        'name' => 'Demo Administrator',
        'email' => 'demo@example.test',
        'password' => 'client-test-password',
        'password_confirmation' => 'client-test-password',
    ];

    public function test_setup_requires_a_configured_key_for_every_operation(): void
    {
        config(['demo-setup.key' => '']);
        $this->get('/developer/set-up')->assertNotFound();
        $this->postJson('/developer/set-up', ['operation' => 'catalogue'])->assertNotFound();

        config(['demo-setup.key' => self::KEY]);
        $this->get('/developer/set-up')->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertDontSee(self::KEY);
        foreach (['full', 'catalogue', 'admin'] as $operation) {
            $this->postJson('/developer/set-up', ['operation' => $operation, 'setup_key' => self::KEY.' '])
                ->assertForbidden();
        }

        $this->assertDatabaseEmpty('admins');
        $this->assertDatabaseEmpty('products');
    }

    public function test_full_setup_streams_each_stage_and_prepares_the_demo(): void
    {
        config(['demo-setup.key' => self::KEY]);

        DB::enableQueryLog();
        try {
            $response = $this->runSetup('full', self::ADMIN);
            $events = $this->events($response);
            $this->assertLessThan(300, count(DB::getQueryLog()), 'Demo setup must limit database round trips.');
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
        $this->assertSame(
            ['admin', 'markets', 'catalogue', 'inventory', 'wholesale', 'pages', 'translations'],
            array_column(array_filter($events, fn ($event) => ($event['status'] ?? null) === 'complete'), 'stage'),
        );
        $this->assertSame('complete', end($events)['type']);
        $this->assertStringNotContainsString(self::KEY, $response->streamedContent());
        $this->assertStringNotContainsString(self::ADMIN['password'], $response->streamedContent());

        $admin = Admin::query()->where('email', self::ADMIN['email'])->sole();
        $this->assertTrue($admin->is_active);
        $this->assertTrue(Hash::check(self::ADMIN['password'], $admin->password));

        $this->assertDatabaseCount('products', 17);
        $this->assertDatabaseCount('wholesale_products', 17);
        $this->assertDatabaseCount('brands', 2);
        $this->assertDatabaseCount('categories', 13);
        $this->assertDatabaseCount('collections', 3);
        $this->assertDatabaseCount('stocks', 34);
        $this->assertDatabaseCount('storefront_pages', 3);
        $this->assertDatabaseCount('storefront_copy', StorefrontContent::sources()->count());

        foreach (['QA' => 32, 'AE' => 35] as $code => $price) {
            $market = Country::query()->findOrFail($code);
            $variant = ProductVariant::query()->where('sku', 'MA-M048')->sole();
            $this->assertTrue($market->canDeliver());
            $this->assertTrue($market->cash_on_delivery_enabled);
            $this->assertTrue($variant->product->is_active);
            $this->assertEquals($price, $variant->marketPrices()->where('country_code', $code)->sole()->regular_price);
            $this->assertGreaterThan(0, $variant->stocks()->where('warehouse_id', $market->warehouse->id)->sole()->quantity);
        }
        $this->assertDatabaseHas('wholesale_products', ['brand_ar' => 'آزوف', 'is_active' => true]);
        $this->withCredentials()->withUnencryptedCookie(StorefrontLocale::COOKIE, 'ar')->getJson('/storefront/content?catalogue=1')
            ->assertOk()->assertJsonPath('catalogue.MA-M048.name', 'حلوى الحليب الكريمية');

        $this->post('/admin/login', ['email' => self::ADMIN['email'], 'password' => self::ADMIN['password']])
            ->assertRedirect('/admin');
        $this->assertAuthenticatedAs($admin, 'admin');
        $this->get('/admin/page-management/home')->assertOk();
    }

    public function test_storefront_only_can_be_rerun_without_resetting_edited_records(): void
    {
        config(['demo-setup.key' => self::KEY]);
        $this->events($this->runSetup('full', self::ADMIN));
        $customer = User::factory()->create();
        $qatar = Country::query()->findOrFail('QA');
        $variant = ProductVariant::query()->where('sku', 'MA-M048')->sole();
        $price = $variant->marketPrices()->where('country_code', 'QA')->sole();
        $market = $variant->product->markets()->where('country_code', 'QA')->sole();
        $batch = $variant->batches()->where('warehouse_id', $qatar->warehouse->id)->firstOrFail();
        $batchCount = DB::table('batches')->count();
        $copyKey = StorefrontContent::sources()->keys()->first();

        $price->update(['regular_price' => 91]);
        $market->update(['is_active' => false]);
        $batch->update(['quantity' => 3]);
        $variant->stocks()->where('warehouse_id', $qatar->warehouse->id)->delete();
        $qatar->update(['delivery_enabled' => false]);
        DB::table('storefront_pages')->where('page', 'home')->update(['revision' => 3]);
        DB::table('storefront_copy')->where('key', $copyKey)->update(['arabic' => 'نص مخصّص']);

        $events = $this->events($this->runSetup('catalogue'));
        $this->assertSame('complete', end($events)['type']);
        $this->assertNotContains('admin', array_column($events, 'stage'));
        $this->assertDatabaseCount('admins', 1);
        $this->assertDatabaseCount('products', 17);
        $this->assertDatabaseCount('wholesale_products', 17);
        $this->assertDatabaseCount('batches', $batchCount);
        $this->assertDatabaseHas('users', ['id' => $customer->id]);
        $this->assertEquals(91, $price->fresh()->regular_price);
        $this->assertFalse($market->fresh()->is_active);
        $this->assertSame(3, $batch->fresh()->quantity);
        $this->assertSame(3, $variant->stocks()->where('warehouse_id', $qatar->warehouse->id)->sole()->quantity);
        $this->assertFalse($qatar->fresh()->delivery_enabled);
        $this->assertDatabaseHas('storefront_pages', ['page' => 'home', 'revision' => 3]);
        $this->assertDatabaseHas('storefront_copy', ['key' => $copyKey, 'arabic' => 'نص مخصّص']);
    }

    public function test_a_catalogue_conflict_rolls_back_earlier_steps_including_the_admin(): void
    {
        config(['demo-setup.key' => self::KEY]);
        $this->seed(MeridianCatalogueSeeder::class);
        ProductVariant::query()->where('sku', 'MA-A521')->update(['sku' => 'EXISTING-SKU']);

        $events = $this->events($this->runSetup('full', self::ADMIN));
        $this->assertSame('error', end($events)['type']);
        $this->assertStringContainsString('MA-A521', end($events)['message']);
        $this->assertDatabaseEmpty('admins');
        $this->assertDatabaseEmpty('stocks');
        $this->assertDatabaseHas('products', ['slug' => 'creamy-milk-candies', 'is_active' => false]);
        $this->assertDatabaseHas('countries', ['code' => 'QA', 'cash_on_delivery_enabled' => false]);
        $this->assertDatabaseEmpty('storefront_pages');
    }

    private function runSetup(string $operation, array $fields = []): TestResponse
    {
        return $this->postJson('/developer/set-up', ['operation' => $operation, 'setup_key' => self::KEY, ...$fields]);
    }

    private function events(TestResponse $response): array
    {
        $response->assertOk()->assertHeader('X-Accel-Buffering', 'no');

        return array_map(
            fn (string $line) => json_decode($line, true, flags: JSON_THROW_ON_ERROR),
            explode("\n", trim($response->streamedContent())),
        );
    }
}
