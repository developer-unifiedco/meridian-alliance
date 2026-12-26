<?php

namespace Tests\Feature;

use App\Actions\CatalogueMedia;
use App\Constants\FileConstants;
use App\Mail\WholesaleQuoteRequest;
use App\Models\Admin;
use App\Models\ProductVariant;
use App\Models\WholesaleProduct;
use App\Models\WholesaleQuote;
use App\Models\WholesaleVariant;
use Database\Seeders\MeridianCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Mail\Transport\ArrayTransport;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class WholesaleQuoteTest extends TestCase
{
    use RefreshDatabase;

    private function enquiry(): array
    {
        return [
            'request_key' => (string) Str::uuid(),
            'company' => 'Example Trading',
            'destination' => 'Doha',
            'country_code' => 'QA',
            'email' => 'buyer@example.com',
            'items' => [
                ['sku' => 'MA-P512', 'cartons' => 2, 'pack' => '9 × 500 g'],
                ['sku' => 'MA-PARKUR-SUNFLOWER', 'cartons' => 3, 'pack' => '8 × 500 g'],
            ],
        ];
    }

    public function test_catalogue_reads_merchandise_cartons_and_export_countries_without_retail_prices(): void
    {
        $this->seed(MeridianCatalogueSeeder::class);
        $catalogue = $this->getJson('/wholesale/catalogue')->assertOk()->json();
        $items = collect($catalogue['groups'])->pluck('products')->collapse()->keyBy('sku');
        $this->assertCount(17, $items);
        $this->assertSame('9 × 500 g', $items['MA-P512']['pack']);
        $this->assertSame(9, $items['MA-P512']['cartonSize']);
        $this->assertStringStartsWith('/', $items['MA-P512']['image']);
        $this->assertArrayNotHasKey('price', $items['MA-P512']);
        $this->assertArrayNotHasKey('stock', $items['MA-P512']);
        $this->assertContains('QA', array_column($catalogue['countries'], 'value'));
        $this->assertContains('AE', array_column($catalogue['countries'], 'value'));
        $this->assertContains('GB', array_column($catalogue['countries'], 'value'));

        $variant = ProductVariant::where('sku', 'MA-P512')->sole();
        $this->assertFalse($variant->product->is_active);
        $variant->update(['carton_size' => 12, 'price' => 99, 'wholesale_enabled' => false]);
        $unchanged = collect($this->getJson('/wholesale/catalogue')->json('groups'))->pluck('products')->collapse()->keyBy('sku');
        $this->assertSame('9 × 500 g', $unchanged['MA-P512']['pack']);

        WholesaleVariant::where('sku', 'MA-P512')->sole()->update(['carton_size' => 12]);
        $updated = collect($this->getJson('/wholesale/catalogue')->json('groups'))->pluck('products')->collapse()->keyBy('sku');
        $this->assertSame('12 × 500 g', $updated['MA-P512']['pack']);
        $this->assertArrayNotHasKey('price', $updated['MA-P512']);
    }

    public function test_quote_is_saved_once_and_goes_to_sales_with_cartons_country_and_buyer_reply_address(): void
    {
        $this->seed(MeridianCatalogueSeeder::class);
        config(['mail.default' => 'smtp', 'services.meridian.wholesale_email' => 'sales@example.com']);
        Mail::fake();
        $enquiry = $this->enquiry();
        $this->postJson('/wholesale/quote', $enquiry)->assertOk()->assertJson(['accepted' => true]);
        $quote = WholesaleQuote::query()->sole();
        $this->postJson('/wholesale/quote', $enquiry)->assertOk()->assertExactJson(['accepted' => true, 'reference' => $quote->reference]);
        $this->postJson('/wholesale/quote', [...$enquiry, 'company' => 'A different company'])->assertConflict();
        $this->assertSame('QA', $quote->country_code);
        $this->assertSame([2, 3], array_column($quote->items, 'cartons'));

        Mail::assertSentCount(1);
        Mail::assertSent(WholesaleQuoteRequest::class, function (WholesaleQuoteRequest $mail) {
            $mail->assertSeeInHtml('9 × 500 g');
            $mail->assertSeeInHtml('8 × 500 g');
            $mail->assertSeeInHtml('Qatar');
            $mail->assertDontSeeInHtml('price');

            return $mail->hasTo('sales@example.com') && $mail->hasReplyTo('buyer@example.com');
        });
    }

    public function test_staff_can_hide_a_wholesale_sku_without_disabling_the_variant(): void
    {
        $this->seed(MeridianCatalogueSeeder::class);
        $variant = ProductVariant::where('sku', 'MA-P512')->sole();
        $admin = Admin::create(['name' => 'Catalogue Admin', 'email' => 'catalogue@example.com', 'password' => 'admin-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin');

        $carton = WholesaleVariant::where('sku', $variant->sku)->sole();
        $product = $carton->product;
        $this->put('/admin/wholesale-products/'.$product->id, [
            ...$product->only(['name', 'brand', 'category']),
            'variants' => [[...$carton->only(['id', 'sku', 'unit', 'is_active']), 'carton_size' => 12]],
            'is_active' => false,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $variant->refresh();
        $this->assertTrue($variant->is_active);
        $this->assertTrue($variant->wholesale_enabled);
        $this->assertSame(9, $variant->carton_size);
        $this->getJson('/wholesale/catalogue')->assertDontSee('MA-P512');
    }

    public function test_staff_can_manage_multiple_cartons_and_buyers_can_quote_each_variant(): void
    {
        $smallCarton = ['sku' => 'B2B-100', 'unit' => 'piece', 'carton_size' => 24, 'is_active' => true];
        $largeCarton = ['sku' => 'B2B-200', 'unit' => 'pack', 'carton_size' => 36, 'net_weight_grams' => 100, 'is_active' => true];
        $payload = [
            'name' => 'Cocoa assortment', 'brand' => 'Meridian', 'category' => 'Wrapped chocolates',
            'is_active' => false, 'ingredients' => 'Cocoa and sugar',
            'variants' => [$smallCarton, $largeCarton],
        ];
        $url = '/admin/wholesale-products';
        $this->postJson($url, $payload)->assertUnauthorized();

        $admin = Admin::create(['name' => 'Catalogue Admin', 'email' => 'catalogue@example.com', 'password' => 'admin-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin');
        $this->post($url, $payload)->assertRedirect()->assertSessionHasNoErrors();
        $this->postJson($url, $payload)->assertUnprocessable()->assertJsonValidationErrors(['variants.0.sku', 'variants.1.sku']);
        $this->postJson($url, [...$payload, 'variants' => []])->assertUnprocessable()->assertJsonValidationErrors('variants');
        $this->getJson('/wholesale/catalogue')->assertDontSee('B2B-100')->assertDontSee('B2B-200');
        $this->get($url.'?search=B2B-200&status=hidden')->assertInertia(fn (Assert $page) => $page
            ->component('admin/wholesale-products')->where('products.total', 1)
            ->where('products.data.0.variants.0.pack', '24 pieces')->where('products.data.0.variants.1.pack', '36 × 100 g'));
        $product = WholesaleProduct::query()->sole();
        [$small, $large] = $product->variants()->pluck('id')->all();
        $payload['is_active'] = true;
        $payload['variants'] = [[...$smallCarton, 'id' => $small, 'carton_size' => 32], [...$largeCarton, 'id' => $large]];
        $edit = $url.'/'.$product->id;
        $this->post($edit, [...$payload, '_method' => 'PUT'])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseMissing('product_variants', ['sku' => 'B2B-100']);
        $this->getJson('/wholesale/catalogue')
            ->assertJsonPath('groups.0.products.0.productId', $product->id)
            ->assertJsonPath('groups.0.products.1.productId', $product->id)
            ->assertJsonPath('groups.0.products.1.foodInformation.Ingredients', 'Cocoa and sugar');

        Mail::fake();
        $this->postJson('/wholesale/quote', [...$this->enquiry(), 'items' => [
            ['sku' => 'B2B-100', 'cartons' => 2, 'pack' => '32 pieces'],
            ['sku' => 'B2B-200', 'cartons' => 3, 'pack' => '36 × 100 g'],
        ]])->assertOk();
        $quote = WholesaleQuote::query()->sole();
        $this->assertSame(['B2B-100', 'B2B-200'], array_column($quote->items, 'sku'));
        $this->assertSame('Cocoa assortment', $quote->items[0]['name']);

        $this->put($edit, [...$payload, 'variants' => [$payload['variants'][0]]])->assertRedirect()->assertSessionHasNoErrors();
        $this->getJson('/wholesale/catalogue')->assertSee('B2B-100')->assertDontSee('B2B-200');
        $this->delete($edit)->assertRedirect()->assertSessionHasNoErrors();
        $this->assertModelMissing($product);
        $this->assertDatabaseMissing('wholesale_variants', ['sku' => 'B2B-100']);
        $this->getJson('/wholesale/catalogue')->assertDontSee('B2B-100');
        $this->get($url.'?search=B2B&page=2')->assertRedirect($url.'?search=B2B&page=1');
        $this->assertSame('B2B-200', $quote->fresh()->items[1]['sku']);
    }

    public function test_wholesale_galleries_preserve_legacy_photos_and_select_images_by_carton(): void
    {
        $disk = Storage::fake(FileConstants::CATALOGUE_DISK);
        $photo = fn (string $name) => UploadedFile::fake()->createWithContent(
            $name.'.webp', file_get_contents(public_path('meridian-assets/assets/motion/A517.webp')),
        );
        $list = '/admin/wholesale-products';
        $payload = [
            'name' => 'Wholesale gallery example', 'brand' => 'Meridian', 'category' => 'Chocolates', 'is_active' => true,
            'image_mode' => 'shared',
            'variants' => [
                ['sku' => 'GALLERY-01', 'unit' => 'pack', 'carton_size' => 12, 'is_active' => true],
                ['sku' => 'GALLERY-02', 'unit' => 'pack', 'carton_size' => 24, 'is_active' => true],
            ],
        ];
        $admin = Admin::create(['name' => 'Catalogue Admin', 'email' => 'catalogue@example.com', 'password' => 'admin-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin')->post($list, [
            ...$payload,
            'shared_images' => [$photo('front'), $photo('back')],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $product = WholesaleProduct::query()->sole();
        $legacy = 'media/example.webp';
        $product->update(['image' => $legacy]);
        [$small, $large] = $product->variants()->get();
        [$first, $second] = $product->attachments()->get();
        $payload['variants'][0]['id'] = $small->id;
        $payload['variants'][1]['id'] = $large->id;
        $edit = $list.'/'.$product->id;
        $shared = array_map(get_file_asset(...), [$legacy, $first->path, $second->path]);
        $this->get($list)->assertInertia(fn (Assert $page) => $page
            ->where('products.data.0.image_mode', 'shared')
            ->has('products.data.0.attachments', 3)
            ->where('products.data.0.attachments.0.path', get_file_asset($legacy)));
        $this->getJson('/wholesale/catalogue')
            ->assertJsonPath('groups.0.products.0.images', $shared)
            ->assertJsonPath('groups.0.products.1.images', $shared);

        $upload = $payload;
        $upload['variants'][1]['images'] = [$photo('large-front'), $photo('large-back')];
        $this->post($edit, [...$upload, '_method' => 'PUT', 'image_mode' => 'variant'])
            ->assertRedirect()->assertSessionHasNoErrors();
        $largePhotos = $product->attachments()->where('wholesale_variant_id', $large->id)->pluck('path')->all();
        $this->assertCount(2, $largePhotos);
        $this->getJson('/wholesale/catalogue')
            ->assertJsonPath('groups.0.products.0.images', $shared)
            ->assertJsonPath('groups.0.products.1.images', array_map(get_file_asset(...), $largePhotos))
            ->assertJsonPath('groups.0.products.1.image', get_file_asset($largePhotos[0]));

        $this->put($edit, $payload)->assertRedirect()->assertSessionHasNoErrors();
        $this->getJson('/wholesale/catalogue')->assertJsonPath('groups.0.products.1.images', $shared);
        $removed = [WholesaleProduct::LEGACY_IMAGE_ID, $first->id];
        $this->put($edit, [...$payload, 'variants' => [$payload['variants'][0]], 'removed_images' => $removed])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->assertNull($product->fresh()->image);
        $this->assertSame([$second->path], $product->attachments()->pluck('path')->all());
        $disk->assertMissing(array_map(CatalogueMedia::key(...), [$first->path, ...$largePhotos]));
        $disk->assertExists(CatalogueMedia::key($second->path));

        $this->delete($edit)->assertRedirect()->assertSessionHasNoErrors();
        $disk->assertMissing(CatalogueMedia::key($second->path));
        $this->assertDatabaseEmpty('wholesale_product_attachments');
    }

    public function test_invalid_country_invalid_lines_and_unavailable_or_changed_cartons_are_rejected(): void
    {
        $this->seed(MeridianCatalogueSeeder::class);
        Mail::fake();
        $data = $this->enquiry();
        $data['country_code'] = 'EXPORT';
        $data['email'] = 'missing';
        $data['items'][] = ['sku' => 'MA-P512', 'cartons' => 0, 'pack' => '4 kg', 'price' => 0];

        $this->postJson('/wholesale/quote', $data)->assertUnprocessable()
            ->assertJsonValidationErrors(['country_code', 'email', 'items.2.sku', 'items.2.cartons', 'items.2']);
        $this->postJson('/wholesale/quote', [...$this->enquiry(), 'items' => []])->assertUnprocessable()
            ->assertJsonValidationErrors(['items']);

        $carton = WholesaleVariant::where('sku', 'MA-P512')->sole();
        $carton->update(['carton_size' => 12]);
        $this->postJson('/wholesale/quote', $this->enquiry())->assertUnprocessable()->assertJsonValidationErrors(['items.0.pack']);
        $carton->update(['is_active' => false]);
        $this->postJson('/wholesale/quote', $this->enquiry())->assertUnprocessable()->assertJsonValidationErrors(['items.0.sku']);
        $this->assertDatabaseEmpty('wholesale_quotes');
        Mail::assertNothingSent();
    }

    public function test_local_mailer_keeps_requests_in_admin_and_staff_can_email_the_quotation_once(): void
    {
        $this->seed(MeridianCatalogueSeeder::class);
        config(['mail.default' => 'log']);
        $this->postJson('/wholesale/quote', $this->enquiry())->assertOk();
        $quote = WholesaleQuote::query()->sole();
        $url = '/admin/wholesale-quotes/'.$quote->reference.'/send';
        $payload = ['quotation' => 'Five cartons, delivery to Doha. Quotation total QAR 500.'];
        $this->postJson($url, $payload)->assertUnauthorized();

        $admin = Admin::create(['name' => 'Sales', 'email' => 'sales@example.com', 'password' => 'admin-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin');
        $this->get('/admin/wholesale-quotes?quote='.$quote->reference)->assertInertia(fn (Assert $page) => $page
            ->component('admin/wholesale-quotes')->where('mailAvailable', false)
            ->where('selected.country', 'Qatar')->where('selected.items.0.cartons', 2));
        $this->postJson($url, $payload)->assertUnprocessable();
        $this->assertNull($quote->fresh()->sent_at);

        $transport = new ArrayTransport;
        config(['mail.default' => 'quote-test', 'mail.mailers.quote-test.transport' => 'quote-test',
            'mail.from' => ['address' => 'from@example.test', 'name' => 'Meridian Alliance'],
        ]);
        Mail::extend('quote-test', fn () => $transport);
        $this->post($url, $payload)->assertRedirect();
        $this->post($url, $payload)->assertRedirect();
        $this->postJson($url, ['quotation' => 'A different quotation'])->assertUnprocessable();
        $this->assertCount(1, $transport->messages());
        $email = $transport->messages()->sole()->getOriginalMessage();
        $this->assertSame('buyer@example.com', $email->getTo()[0]->getAddress());
        $this->assertStringContainsString('QAR 500', $email->getHtmlBody());
        $this->assertSame($admin->id, $quote->fresh()->sent_by_admin_id);
        $this->assertNotNull($quote->fresh()->sent_at);
    }
}
