<?php

namespace Tests\Feature;

use App\Constants\OrderStatus;
use App\Models\Admin;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Country;
use App\Models\Product;
use App\Models\User;
use App\Support\OrderNumber;
use App\Support\ShoppingCountry;
use App\Support\StorefrontLocale;
use App\Support\StorefrontPages;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class MeridianStorefrontTest extends TestCase
{
    use RefreshDatabase;

    public function test_page_management_exposes_arabic_text_and_accepts_the_translated_defaults(): void
    {
        $admin = Admin::create(['name' => 'Page Admin', 'email' => 'page-admin@example.com', 'password' => 'test-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin');

        foreach (StorefrontPages::PAGES as $page) {
            $path = '/admin/page-management/'.$page;
            $this->get($path)->assertOk()->assertInertia(fn (Assert $props) => $props
                ->component('admin/page-management')
                ->where('page', $page)
                ->where('fields', fn ($fields) => $fields->isNotEmpty() && $fields->every(fn ($field) => filled($field['arabic'])))
            );
            $this->putJson($path, ['revision' => 0, 'settings' => StorefrontPages::defaults($page)])
                ->assertRedirect($path)->assertSessionHasNoErrors();
        }

        $response = $this->withCredentials()->withUnencryptedCookie(StorefrontLocale::COOKIE, 'ar')->getJson('/storefront/content')
            ->assertOk()
            ->assertJsonPath('language', 'ar')
            ->assertJsonPath('pages.shop.titleAr', 'من حلوى الفواكه الهلامية إلى الشوكولاتة المقرمشة.')
            ->assertJsonPath('pages.home.sections.4.titleAr', 'حلوى الحليب');
        $this->assertSame('كيف أطلب عرض سعر للجملة؟', $response->json('copy')['How do I request a wholesale quote?']);
    }

    public function test_showcase_slide_and_floating_art_are_published_and_can_be_reset_to_the_preset(): void
    {
        Storage::fake('homepage_images');
        $admin = Admin::create(['name' => 'Page Admin', 'email' => 'range@example.test', 'password' => 'test-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin');
        $path = '/admin/page-management/home';
        $out = 'pages.home.sections.2.showcase';
        $settings = StorefrontPages::defaults('home');
        $settings['sections'][2]['showcase'] = [
            'chapters' => ['parkur-mini' => ['color' => '#afbc42', 'navHref' => '/products']],
            'slides' => ['A517' => [
                'title' => ['en' => 'Roasted hazelnut', 'ar' => 'بندق محمص'],
                'href' => '/products?collection=parkur-mini',
                'pieces' => [5 => 'upload:peanut'],
            ]],
            'browseHref' => '/products',
        ];
        $this->getJson('/storefront/content')->assertJsonMissingPath($out);
        $this->post($path, [
            '_method' => 'PUT',
            'revision' => 0,
            'content' => json_encode($settings, JSON_THROW_ON_ERROR),
            'uploads' => ['peanut' => UploadedFile::fake()->createWithContent(
                'peanut.webp', file_get_contents(public_path('meridian-assets/assets/motion/A517.webp')),
            )],
        ])->assertRedirect($path)->assertSessionHasNoErrors();

        $published = $this->getJson('/storefront/content')
            ->assertOk()
            ->assertJsonPath($out.'.slides.A517.title.ar', 'بندق محمص')
            ->assertJsonPath($out.'.slides.A517.href', '/products?collection=parkur-mini')
            ->assertJsonPath($out.'.chapters.parkur-mini.navHref', '/products')
            ->assertJsonMissingPath($out.'.slides.A521');
        $image = $published->json($out.'.slides.A517.pieces.5');
        $this->assertStringStartsWith('/commerce-assets/homepage/showcase/', $image);
        Storage::disk('homepage_images')->assertExists('showcase/'.basename($image));

        $settings['sections'][2]['showcase']['slides']['A517']['href'] = 'javascript:alert(1)';
        $this->putJson($path, ['revision' => 1, 'settings' => $settings])
            ->assertUnprocessable()->assertJsonValidationErrors('showcase.slides.A517.href');
        $this->putJson($path, ['revision' => 0, 'settings' => StorefrontPages::defaults('home')])
            ->assertUnprocessable()->assertJsonValidationErrors('revision');

        $this->putJson($path, ['revision' => 1, 'settings' => StorefrontPages::defaults('home')])
            ->assertRedirect($path)->assertSessionHasNoErrors();
        $this->getJson('/storefront/content')->assertJsonMissingPath($out);
    }

    public function test_retail_catalogue_lists_market_offers_and_searchable_variants(): void
    {
        $product = $this->product();
        $variant = $product->variants()->sole();
        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'QA')->getJson('/api/storefront/catalogue')
            ->assertOk()->assertJsonCount(1, 'products')
            ->assertJsonPath('products.0.name', 'Assorted pralines')
            ->assertJsonPath('products.0.currency', 'QAR')
            ->assertJsonPath('products.0.variants.0.price', 16)
            ->assertJsonPath('products.0.variants.0.compareAt', 24)
            ->assertJsonPath('products.0.variants.0.available', true)
            ->assertJsonPath('products.0.categoryIds.0', (string) $product->category_id)
            ->assertJsonMissingPath('products.0.family')->assertJsonMissingPath('products.0.notes');

        $this->withCookie(ShoppingCountry::COOKIE, 'AE')->getJson('/api/storefront/catalogue')
            ->assertOk()->assertJsonCount(1, 'products')
            ->assertJsonPath('products.0.variants.0.price', 29)
            ->assertJsonPath('products.0.variants.0.currency', 'AED')
            ->assertJsonPath('products.0.variants.0.available', false);

        $this->getJson('/api/storefront/catalogue/options/products?q=29004455')
            ->assertOk()->assertJsonPath('items.0.value', (string) $product->id);
        $this->get('/discover/products/'.$product->id.'?variant='.$variant->id)
            ->assertOk()->assertSee('Meridian Alliance')->assertDontSee('Nafeesathul Mariyam');
    }

    public function test_discovery_filters_keep_products_within_the_brand_and_sort_the_listing(): void
    {
        $product = $this->product();
        $brand = $product->brand;
        $category = $product->category;
        $parent = Category::create(['name' => 'Sweets', 'slug' => 'sweets', 'sort_order' => 1]);
        $category->update(['parent_id' => $parent->id]);

        $range = Collection::create(['type' => 'product', 'name' => 'Praline range', 'slug' => 'praline-range']);
        $range->products()->attach($product->id);
        $brands = Collection::create(['type' => 'brand', 'name' => 'Brand selection', 'slug' => 'brand-selection', 'sort_order' => 1]);
        $brands->brands()->attach($brand->id);
        Collection::create(['type' => 'product', 'name' => 'Unrelated range', 'slug' => 'unrelated-range']);

        $otherBrand = Brand::create(['name' => 'Other brand', 'slug' => 'other-brand']);
        $other = Product::create([
            'name' => 'Other pralines', 'slug' => 'other-pralines',
            'brand_id' => $otherBrand->id, 'category_id' => $category->id,
        ]);
        $other->markets()->create(['country_code' => 'QA', 'is_active' => true]);
        $other->variants()->create(['sku' => 'MA-OTHER-PRALINES', 'name' => 'Pack', 'price' => 0])
            ->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 15]);
        $range->products()->attach($other->id);

        $jellies = Category::create(['name' => 'Jellies', 'slug' => 'jellies', 'parent_id' => $parent->id]);
        $drops = Product::create([
            'name' => 'Zesty drops', 'slug' => 'zesty-drops',
            'brand_id' => $brand->id, 'category_id' => $jellies->id,
        ]);
        $drops->markets()->create(['country_code' => 'QA', 'is_active' => true]);
        $drops->variants()->create(['sku' => 'MA-ZESTY-DROPS', 'name' => 'Pack', 'price' => 0])
            ->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 20]);

        $brandPath = '/discover/brands/'.$brand->id;
        $categoryPath = '/discover/categories/'.$category->id.'?brand='.$brand->id;
        $collectionPath = '/discover/collections/'.$range->id.'?brand='.$brand->id;
        $this->get($brandPath)->assertInertia(fn (Assert $page) => $page
            ->component('discover')
            ->where('record.href', $brandPath)
            ->where('memberSource', 'products')
            ->has('members.data', 2)
            ->where('members.data.0.value', (string) $product->id)
            ->has('related.categories', 3)
            ->where('related.categories.0.parentId', (string) $parent->id)
            ->where('related.categories.0.href', $brandPath.'?category='.$category->id)
            ->has('related.collections', 1)
            ->where('related.collections.0.href', $brandPath.'?collection='.$range->id));

        $this->get($brandPath.'?category='.$parent->id.'&sort=za')->assertInertia(fn (Assert $page) => $page
            ->where('filters.category', (string) $parent->id)
            ->where('filters.sort', 'za')
            ->where('related.categories.0.href', $brandPath.'?category='.$category->id.'&sort=za')
            ->has('members.data', 2)
            ->where('members.data.0.value', (string) $drops->id));
        $this->get($brandPath.'?category='.$category->id)->assertInertia(fn (Assert $page) => $page
            ->where('filters.category', (string) $category->id)
            ->has('members.data', 1)
            ->where('members.data.0.value', (string) $product->id));
        $this->get($brandPath.'?collection='.$range->id)->assertInertia(fn (Assert $page) => $page
            ->where('filters.collection', (string) $range->id)
            ->has('members.data', 1)
            ->where('members.data.0.value', (string) $product->id));

        foreach ([$categoryPath, $collectionPath] as $path) {
            $this->get($path)->assertInertia(fn (Assert $page) => $page
                ->where('brand.href', $brandPath)
                ->has('members.data', 1)
                ->where('members.data.0.value', (string) $product->id));
        }
        foreach (['/discover/categories/'.$category->id, '/discover/collections/'.$range->id] as $path) {
            $this->get($path.'?sort=za')->assertInertia(fn (Assert $page) => $page
                ->where('filters.sort', 'za')
                ->has('members.data', 2)
                ->where('members.data.0.value', (string) $other->id));
        }
        $this->get('/discover/collections/'.$brands->id)->assertInertia(fn (Assert $page) => $page
            ->where('memberSource', 'brands')->where('members.data.0.href', $brandPath));
        $this->get('/discover/products/'.$product->id)->assertInertia(fn (Assert $page) => $page
            ->where('brandHref', $brandPath));
    }

    public function test_storefront_uses_the_catalogue_menu_unless_an_admin_publishes_a_custom_menu(): void
    {
        $brand = Brand::create(['name' => 'Live brand', 'name_ar' => 'العلامة', 'slug' => 'live-brand']);
        Brand::create(['name' => 'Hidden brand', 'slug' => 'hidden-brand', 'is_active' => false]);
        $href = '/discover/brands/'.$brand->id;
        $automatic = $this->getJson('/storefront/content')->assertOk()
            ->assertJsonPath('megaMenu.0.href', '/brands')
            ->assertJsonPath('megaMenu.0.columns.0.links.0.href', $href)
            ->assertJsonPath('megaMenu.0.columns.0.links.0.labelAr', 'العلامة')
            ->assertJsonMissing(['label' => 'Hidden brand'])
            ->json('megaMenu');

        $admin = Admin::create(['name' => 'Navigation admin', 'email' => 'navigation@example.test', 'password' => 'test-password', 'is_active' => true]);
        $tab = [...$automatic[0], 'label' => 'Our suppliers', 'footerText' => 'Explore the range'];
        $tab['columns'][0]['links'][0]['label'] = 'Meet the brand';
        $this->actingAs($admin, 'admin')->post('/admin/mega-menu', [
            'enabled' => true, 'revision' => 0, 'content' => json_encode([$tab], JSON_THROW_ON_ERROR),
        ])->assertRedirect('/admin/mega-menu')->assertSessionHasNoErrors();
        $this->putJson('/admin/page-management/navigation', [
            'revision' => 0,
            'settings' => ['links' => [['id' => 'supplier', 'label' => 'Supplier', 'href' => $href]], 'copy' => []],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->getJson('/storefront/content')->assertOk()
            ->assertJsonCount(1, 'megaMenu')
            ->assertJsonPath('megaMenu.0.label', 'Our suppliers')
            ->assertJsonPath('megaMenu.0.footerText', 'Explore the range')
            ->assertJsonPath('megaMenu.0.columns.0.links.0.label', 'Meet the brand')
            ->assertJsonPath('megaMenu.0.columns.0.links.0.href', $href)
            ->assertJsonPath('pages.navigation.links.0.href', $href);
        $this->getJson('/admin/page-preview-data')->assertOk()
            ->assertJsonPath('catalogueMenu.0.label', 'Brands');

        $this->post('/admin/mega-menu', [
            'enabled' => false, 'revision' => 1, 'content' => json_encode([$tab], JSON_THROW_ON_ERROR),
        ])->assertRedirect()->assertSessionHasNoErrors();
        $brand->update(['name' => 'Renamed brand']);
        $this->getJson('/storefront/content')->assertOk()
            ->assertJsonPath('megaMenu.0.columns.0.links.0.label', 'Renamed brand');
    }

    public function test_legacy_shop_redirects_to_the_only_catalogue_and_retains_query_parameters(): void
    {
        $this->get('/shop?category=3&brand=5&collection=featured&q=milk+candy')
            ->assertStatus(301)->assertRedirect('/products?brand=5&category=3&collection=featured&q=milk%20candy');
        $this->get('/products?q=milk')
            ->assertOk()->assertSee('rel="canonical" href="'.url('/products').'"', false)
            ->assertSee('noindex, follow');
        $this->get('/products?page=2')
            ->assertOk()->assertSee('rel="canonical" href="'.url('/products?page=2').'"', false);
        $this->get('/sitemaps/pages/1.xml')->assertOk()->assertDontSee(url('/shop'));
    }

    public function test_shop_provides_localized_category_names_and_parent_ids(): void
    {
        $parent = Category::create(['name' => 'Candies', 'name_ar' => 'الحلويات', 'slug' => 'candies']);
        $child = Category::create([
            'name' => 'Milk candies', 'name_ar' => 'حلوى الحليب',
            'slug' => 'milk-candies', 'parent_id' => $parent->id,
        ]);

        $this->getJson('/api/storefront/shop?lang=ar')->assertOk()
            ->assertJsonFragment([
                'value' => (string) $parent->id, 'slug' => 'candies',
                'name' => 'الحلويات', 'parentId' => null, 'label' => 'الحلويات',
            ])
            ->assertJsonFragment([
                'value' => (string) $child->id, 'slug' => 'milk-candies',
                'name' => 'حلوى الحليب', 'parentId' => (string) $parent->id,
                'label' => 'الحلويات › حلوى الحليب',
            ]);
    }

    public function test_shop_filters_the_full_market_catalogue_before_paginating(): void
    {
        $first = $this->product();
        $category = Category::create(['name' => 'Filled chocolate', 'slug' => 'filled-chocolate', 'parent_id' => $first->category_id]);
        $collection = Collection::create(['type' => 'brand', 'slug' => 'house-brands', 'name' => 'House brands']);
        $collection->brands()->attach($first->brand_id);
        $ids = [];

        foreach (range(1, 25) as $position) {
            $product = Product::create([
                'name' => sprintf('Cocoa sweet %02d', $position), 'slug' => 'cocoa-sweet-'.$position,
                'brand_id' => $first->brand_id, 'category_id' => $category->id,
                'search_aliases' => 'ganache',
            ]);
            $product->markets()->create(['country_code' => 'QA', 'is_active' => true]);
            $product->variants()->create(['sku' => 'MA-COCOA-'.$position, 'name' => 'Pack', 'price' => 0])
                ->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 10]);
            $ids[] = 'catalogue:'.$product->id;
        }

        $path = '/api/storefront/shop?'.http_build_query([
            'q' => 'ganache pack',
            'category' => $first->category_id,
            'brand' => $first->brand->slug,
            'collection' => $collection->slug,
            'sort' => 'za',
        ]);
        $this->getJson($path)->assertOk()->assertJsonCount(24, 'products')
            ->assertJsonPath('total', 25)->assertJsonPath('lastPage', 2)
            ->assertJsonPath('from', 1)->assertJsonPath('to', 24)
            ->assertJsonPath('products.0.id', $ids[24])->assertJsonPath('products.23.id', $ids[1]);
        $this->getJson($path.'&page=2')->assertOk()->assertJsonCount(1, 'products')
            ->assertJsonPath('page', 2)->assertJsonPath('from', 25)->assertJsonPath('to', 25)
            ->assertJsonPath('products.0.id', $ids[0]);
        $this->getJson($path.'&page=100')->assertOk()->assertJsonPath('page', 2)->assertJsonPath('products.0.id', $ids[0]);
        $this->getJson('/api/storefront/shop?q=%25')->assertOk()->assertJsonPath('total', 0);
        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'AE')->getJson($path)
            ->assertOk()->assertJsonPath('total', 0)->assertJsonPath('page', 1);
    }

    public function test_shop_saved_products_accept_legacy_skus_and_do_not_expose_prices_in_unlisted_markets(): void
    {
        $product = $this->product();
        $variant = $product->variants()->sole();
        $product->markets()->where('country_code', 'AE')->update(['is_active' => false]);

        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'AE');
        $this->postJson('/api/storefront/shop', ['saved' => ['sku:'.$variant->sku, 'catalogue:'.$product->id]])
            ->assertOk()->assertJsonCount(1, 'products')->assertJsonPath('products.0.id', 'catalogue:'.$product->id)
            ->assertJsonPath('products.0.price', null)->assertJsonPath('products.0.variants', [])
            ->assertJsonPath('products.0.skus', [$variant->sku]);
        $this->postJson('/api/storefront/shop', ['saved' => []])->assertOk()->assertJsonPath('total', 0);
        $this->getJson('/api/storefront/shop')->assertOk()->assertJsonPath('total', 0);
    }

    public function test_retail_catalogue_keeps_collection_merchandising_order_and_market_membership(): void
    {
        $first = $this->product();
        $second = Product::create([
            'brand_id' => $first->brand_id, 'category_id' => $first->category_id,
            'name' => 'Hazelnut chocolate', 'slug' => 'hazelnut-chocolate',
        ]);
        $second->markets()->create(['country_code' => 'QA', 'is_active' => true]);
        $second->variants()->create(['sku' => 'MA-HAZELNUT', 'name' => 'Pack', 'price' => 0])
            ->marketPrices()->create(['country_code' => 'QA', 'regular_price' => 10]);
        $featured = Collection::create(['type' => 'product', 'slug' => 'featured', 'name' => 'Featured']);
        $featured->products()->attach([$second->id => ['sort_order' => 1], $first->id => ['sort_order' => 2]]);

        $this->getJson('/storefront/content?catalogue=1')->assertOk()
            ->assertJsonPath('collections.0.id', 'featured')
            ->assertJsonPath('collections.0.productIds', [$second->id, $first->id]);
        $this->getJson('/api/storefront/shop?collection=featured')->assertOk()
            ->assertJsonPath('products.0.id', 'catalogue:'.$second->id)
            ->assertJsonPath('products.1.id', 'catalogue:'.$first->id);
        $this->withCredentials()->withCookie(ShoppingCountry::COOKIE, 'AE')->getJson('/api/storefront/catalogue')
            ->assertOk()->assertJsonCount(1, 'products')
            ->assertJsonPath('collections.0.productIds', ['catalogue:'.$first->id]);
    }

    public function test_admin_product_pages_exclude_retired_fields_and_legacy_public_pages_are_retired(): void
    {
        $product = $this->product();
        $admin = Admin::create(['name' => 'Catalogue Admin', 'email' => 'catalogue-test@example.com', 'password' => 'test-password', 'is_active' => true]);
        $this->actingAs($admin, 'admin')->get('/admin/products/'.$product->id)
            ->assertInertia(fn (Assert $page) => $page->component('admin/product-show')
                ->missing('concerns')->missing('product.scent_family_id')->missing('product.top_note')
                ->where('foodInformation.Ingredients', 'Cocoa and sugar'));
        $this->get('/admin/options/scent-families')->assertNotFound();
        $this->get('/commerce-homepage-preview')->assertRedirect('/');
        $this->getJson('/api/storefront/house-homepage')->assertNotFound();
    }

    public function test_meridian_order_numbers_and_existing_order_links_resolve(): void
    {
        $customer = User::factory()->create();
        foreach (['NM-75000', 'MA-75001'] as $number) {
            $customer->orders()->create([
                'order_number' => $number, 'shipping_address' => [], 'subtotal' => 16, 'total_amount' => 16,
                'status' => OrderStatus::CONFIRMED,
            ]);
        }

        $this->assertSame('MA-', OrderNumber::PREFIX);
        $this->assertSame('MA-75001', OrderNumber::current('ma-75001'));
        foreach (['nm-75000', 'ZYL-75000'] as $linkNumber) {
            $this->actingAs($customer)->get('/my-orders/'.$linkNumber)->assertOk()
                ->assertInertia(fn (Assert $page) => $page->where('order.number', 'NM-75000')->missing('houseHomepage'));
        }
        $this->get('/my-orders/MA-75001')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('order.number', 'MA-75001'));
    }

    private function product(): Product
    {
        $brand = Brand::create(['name' => 'Azov', 'slug' => 'azov']);
        $category = Category::create(['name' => 'Chocolates', 'slug' => 'chocolates']);
        $product = Product::create([
            'name' => 'Assorted pralines', 'slug' => 'assorted-pralines', 'brand_id' => $brand->id, 'category_id' => $category->id,
            'ingredients' => 'Cocoa and sugar',
        ]);
        $variant = $product->variants()->create(['sku' => 'MA-PRALINES', 'name' => '200 g pack', 'price' => 0]);
        foreach (['QA' => [24, 16], 'AE' => [29, null]] as $country => [$regular, $offer]) {
            $product->markets()->create(['country_code' => $country, 'is_active' => true]);
            $variant->marketPrices()->create(['country_code' => $country, 'regular_price' => $regular, 'offer_price' => $offer]);
        }
        $variant->batches()->create([
            'warehouse_id' => Country::findOrFail('QA')->warehouse->id,
            'batch_number' => 'MERIDIAN-QA', 'expires_at' => today()->addWeek(), 'quantity' => 12,
        ]);
        $variant->update(['barcode' => '29004455']);

        return $product;
    }
}
