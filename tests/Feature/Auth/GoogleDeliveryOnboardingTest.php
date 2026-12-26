<?php

namespace Tests\Feature\Auth;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Country;
use App\Models\Product;
use App\Models\User;
use App\Notifications\CustomerSignInLink;
use App\Support\ShoppingCountry;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class GoogleDeliveryOnboardingTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('deliveryAddresses')]
    public function test_google_signup_saves_the_delivery_address_before_sign_in_and_can_use_it_at_checkout(
        string $code,
        string $currency,
        array $address,
        string $requiredField,
    ): void {
        $this->fakeGoogle();
        $country = Country::query()->firstOrCreate(['code' => $code], [
            'currency_code' => $currency,
            'is_active' => true,
        ]);
        $country->update(['delivery_enabled' => true, 'delivery_fee' => 12, 'cash_on_delivery_enabled' => true]);
        $warehouse = $country->warehouse()->firstOrCreate([], ['name' => 'Test warehouse', 'timezone' => 'UTC']);
        if ($code === 'AE') {
            $country->deliveryAreas()->create(['match_key' => 'marina', 'name' => 'Marina', 'fee' => 14]);
        }

        $brand = Brand::create(['name' => 'Onboarding test', 'slug' => 'onboarding-test']);
        $category = Category::create(['name' => 'Chocolate', 'slug' => 'chocolate']);
        $product = Product::create([
            'name' => 'Pralines', 'slug' => 'pralines', 'brand_id' => $brand->id, 'category_id' => $category->id,
        ]);
        $variant = $product->variants()->create(['sku' => 'MA-ONBOARDING', 'name' => 'Single pack', 'price' => 0]);
        $product->markets()->create(['country_code' => $code, 'is_active' => true]);
        $variant->marketPrices()->create(['country_code' => $code, 'regular_price' => 50]);
        $variant->batches()->create([
            'warehouse_id' => $warehouse->id, 'batch_number' => 'ONBOARDING-TEST', 'quantity' => 5, 'expires_at' => today()->addWeek(),
        ]);

        $this->withCookie(ShoppingCountry::COOKIE, $code)
            ->post(route('checkout.start'), ['items' => [['variantId' => $variant->id, 'quantity' => 1]]])
            ->assertRedirect(route('login'));
        $this->get(route('google.callback'))->assertRedirect(route('google.delivery'));
        $this->assertGuest('web');
        $this->assertDatabaseMissing('users', ['email' => 'google-customer@example.test']);

        $this->get(route('google.delivery'))->assertInertia(fn (Assert $page) => $page
            ->component('auth/google-sign-up')
            ->where('auth.user', null)
            ->where('initialCountry', $code)
            ->where('googleSignup.checkoutCountry.code', $code)
            ->where('googleSignup.newCustomer', true)
            ->where('googleSignup.saveUrl', route('google.delivery.save', absolute: false))
            ->where('customer.name', 'Google Customer')
            ->has('googleSignup.attempt'));
        $attempt = session('google_sign_in.pending.attempt');
        $fields = [
            ...$address,
            'attempt' => $attempt,
            'phone' => '+14165550102',
            'country_code' => $code,
            'profile_consent' => true,
            'marketing_opt_in' => false,
        ];

        $this->postJson(route('google.delivery.save'), [...$fields, $requiredField => ''])
            ->assertUnprocessable()->assertJsonValidationErrors($requiredField);
        $this->assertGuest('web');
        $this->assertDatabaseCount('user_addresses', 0);

        $this->post(route('google.delivery.save'), $fields)
            ->assertRedirect(route('checkout.show'))->assertSessionMissing('google_sign_in.pending');
        $customer = User::query()->where('email', 'google-customer@example.test')->sole();
        $this->assertAuthenticatedAs($customer, 'web');
        $this->assertNotNull($customer->email_verified_at);
        $this->assertSame($code, $customer->profile_country);
        $this->assertSame($code, $customer->registration_country);
        $this->assertSame($fields['phone'], $customer->phone);
        $this->assertNull($customer->marketing_opted_in_at);
        $saved = $customer->addresses()->sole();
        $this->assertDatabaseHas('user_addresses', [...$address, 'id' => $saved->id, 'country_code' => $code]);

        $this->get(route('checkout.show'))->assertInertia(fn (Assert $page) => $page
            ->component('checkout')
            ->where('selectedAddress.id', $saved->id)
            ->where('selectedAddress.complete', true)
            ->where('selectedAddress.deliveryIssue', null));
        $this->post(route('checkout.delivery'), [
            'order_number' => session('checkout.number'),
            'address_id' => $saved->id,
            'confirm' => true,
        ])->assertRedirect(route('checkout.show'));
        $this->get(route('checkout.show'))->assertInertia(fn (Assert $page) => $page->where('stage', 'card'));

        $this->post(route('logout'));
        $this->get(route('google.callback'))->assertRedirect(route('products'));
        $this->assertAuthenticatedAs($customer, 'web');
        $this->assertDatabaseCount('user_addresses', 1);
    }

    public static function deliveryAddresses(): array
    {
        return [
            'Qatar national address' => ['QA', 'QAR', [
                'city' => 'Doha', 'zone_number' => '05', 'street_number' => '10', 'building_number' => '7',
            ], 'zone_number'],
            'UAE emirate and delivery area' => ['AE', 'AED', [
                'city' => 'Dubai', 'delivery_area_key' => 'marina', 'address_line' => 'Marina Street, Building 12', 'unit' => '4A',
            ], 'delivery_area_key'],
            'another country configured by admin' => ['CA', 'CAD', [
                'city' => 'Toronto', 'state' => 'Ontario', 'address_line' => '120 Test Street', 'unit' => 'Unit 14', 'pincode' => 'M5V 2T6',
            ], 'address_line'],
        ];
    }

    public function test_google_signup_returns_to_the_store_page_that_started_sign_up(): void
    {
        $this->fakeGoogle();
        $destination = '/shop?category=chocolates&q=pralines';
        $this->withHeader('referer', url($destination))
            ->get(route('register'))->assertSessionHas('url.intended', $destination);

        $this->flushHeaders()
            ->withSession(['_previous.url' => url('/wholesale/catalogue')])
            ->get(route('google.redirect', ['from' => 'register']))->assertRedirect();

        $this->withSession(['url.intended' => '/wholesale'])
            ->get(route('google.callback'))->assertRedirect(route('google.delivery'));
        $this->get(route('google.delivery'))->assertInertia(fn (Assert $page) => $page
            ->component('auth/google-sign-up')->where('auth.user', null));

        $this->withSession(['url.intended' => '/my-orders'])
            ->post(route('google.delivery.save'), [
                ...self::deliveryAddresses()['Qatar national address'][2],
                'attempt' => session('google_sign_in.pending.attempt'),
                'phone' => '55551122',
                'country_code' => 'QA',
                'profile_consent' => true,
            ])->assertRedirect($destination)->assertSessionMissing('url.intended');

        $this->assertAuthenticated('web');
    }

    public function test_google_signup_rejects_a_mismatched_or_expired_signup_attempt(): void
    {
        $this->fakeGoogle();
        $this->get(route('google.callback'))->assertRedirect(route('google.delivery'));
        $attempt = session('google_sign_in.pending.attempt');
        $this->post(route('google.delivery.save'), ['attempt' => 'different-attempt'])
            ->assertRedirect(route('google.delivery'));
        $this->assertGuest('web');
        $this->assertDatabaseCount('user_addresses', 0);

        $this->travel(31)->minutes();
        $this->post(route('google.delivery.save'), ['attempt' => $attempt])
            ->assertRedirect(route('login'))->assertSessionMissing('google_sign_in.pending');
        $this->assertGuest('web');
        $this->assertDatabaseMissing('users', ['email' => 'google-customer@example.test']);
    }

    public function test_existing_google_account_without_an_address_completes_its_original_account(): void
    {
        $this->fakeGoogle();
        $customer = User::factory()->create(['email' => 'google-customer@example.test']);
        $customer->forceFill(['google_id' => 'verified-google-subject'])->save();
        $this->get(route('google.callback'))->assertRedirect(route('google.delivery'));
        $this->assertGuest('web');

        $this->post(route('google.delivery.save'), [
            ...self::deliveryAddresses()['Qatar national address'][2],
            'attempt' => session('google_sign_in.pending.attempt'),
            'phone' => '55551122',
            'country_code' => 'QA',
            'profile_consent' => true,
        ])->assertRedirect(route('products'))->assertCookie(ShoppingCountry::COOKIE, 'QA');

        $this->assertAuthenticatedAs($customer, 'web');
        $this->assertDatabaseHas('user_addresses', ['user_id' => $customer->id, 'zone_number' => '05']);
        $this->assertSame(1, User::where('email', $customer->email)->count());
    }

    public function test_google_sign_in_links_an_existing_email_account_and_keeps_password_recovery(): void
    {
        $this->fakeGoogle(['email' => 'Google-Customer@gmail.com']);
        $customer = User::factory()->create(['email' => 'google-customer@gmail.com']);

        $this->withSession(['url.intended' => '/checkout'])
            ->get(route('google.callback'))->assertRedirect('/checkout')->assertSessionMissing('google_sign_in.pending');
        $this->assertAuthenticatedAs($customer, 'web');
        $this->assertSame('verified-google-subject', $customer->fresh()->google_id);
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseCount('user_addresses', 0);

        $this->post(route('logout'));
        $this->fakeGoogle(['email' => 'changed-email@gmail.com']);
        $this->get(route('google.callback'))->assertRedirect(route('products'));
        $this->assertAuthenticatedAs($customer, 'web');
        $this->assertSame('google-customer@gmail.com', $customer->fresh()->email);

        $this->post(route('logout'));
        Notification::fake();
        $this->post(route('password.email'), ['email' => $customer->email])->assertRedirect();
        Notification::assertSentTo($customer, ResetPassword::class);
    }

    public function test_google_sign_in_keeps_two_factor_authentication_for_an_existing_workspace_account(): void
    {
        $this->fakeGoogle(['hd' => 'example.test']);
        $customer = User::factory()->withTwoFactor()->create(['email' => 'google-customer@example.test']);
        config(['auth.customer_mode' => 'google']);

        $this->withSession(['url.intended' => '/checkout'])->get(route('google.callback'))
            ->assertRedirect(route('two-factor.login'))->assertSessionHas('login.id', $customer->id);
        $this->assertGuest('web');
        $this->get(route('two-factor.login'))->assertOk();
        $this->post(route('two-factor.login.store'), ['recovery_code' => 'recovery-code-1'])->assertRedirect('/checkout');
        $this->assertAuthenticatedAs($customer, 'web');
    }

    #[DataProvider('passwordConfirmationEmails')]
    public function test_password_registration_can_link_google_on_the_first_sign_in(string $email): void
    {
        $this->fakeGoogle(['email' => $email]);
        $credentials = ['email' => $email, 'password' => 'password'];
        $this->post(route('register.store'), ['name' => 'Password Customer', ...$credentials])->assertRedirect();
        $customer = User::where('email', $email)->sole();
        $this->assertAuthenticatedAs($customer, 'web');
        $this->post(route('logout'));

        $this->withSession(['url.intended' => '/checkout'])->get(route('google.callback'))
            ->assertRedirect(route('login'))->assertSessionHas('google_sign_in.link.user_id', $customer->id);
        $this->assertGuest('web');
        $this->get(route('login'))->assertInertia(fn (Assert $page) => $page
            ->component('auth/login')->where('status', 'Sign in with your existing email and password once to connect Google to your account.'));
        $this->post(route('login.store'), [...$credentials, 'password' => 'wrong-password'])->assertSessionHasErrors('email');
        $this->assertNull($customer->fresh()->google_id);

        $this->post(route('login.store'), $credentials)->assertRedirect('/checkout')
            ->assertSessionMissing('google_sign_in.link');
        $this->assertSame('verified-google-subject', $customer->fresh()->google_id);
        $this->assertNull($customer->fresh()->email_verified_at);

        $this->post(route('logout'));
        $this->get(route('google.callback'))->assertRedirect(route('products'));
        $this->assertAuthenticatedAs($customer, 'web');
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseCount('user_addresses', 0);
    }

    public static function passwordConfirmationEmails(): array
    {
        return [
            'unverified Gmail address' => ['new-customer@gmail.com'],
            'third-party email address' => ['new-customer@example.test'],
        ];
    }

    public function test_password_confirmation_waits_for_two_factor_authentication_before_linking_google(): void
    {
        $this->fakeGoogle();
        $customer = User::factory()->withTwoFactor()->create(['email' => 'google-customer@example.test']);
        $this->get(route('google.callback'))->assertRedirect(route('login'));

        $this->post(route('login.store'), ['email' => $customer->email, 'password' => 'password'])
            ->assertRedirect(route('two-factor.login'));
        $this->assertGuest('web');
        $this->assertNull($customer->fresh()->google_id);

        $this->post(route('two-factor.login.store'), ['recovery_code' => 'recovery-code-1'])->assertRedirect(route('products'));
        $this->assertAuthenticatedAs($customer, 'web');
        $this->assertSame('verified-google-subject', $customer->fresh()->google_id);
    }

    public function test_expired_google_link_confirmation_leaves_password_sign_in_available(): void
    {
        $this->fakeGoogle();
        $customer = User::factory()->create(['email' => 'google-customer@example.test']);
        $this->get(route('google.callback'))->assertRedirect(route('login'));
        $this->travel(11)->minutes();

        $this->post(route('login.store'), ['email' => $customer->email, 'password' => 'password'])
            ->assertRedirect(route('products'))->assertSessionMissing('google_sign_in.link');
        $this->assertAuthenticatedAs($customer, 'web');
        $this->assertNull($customer->fresh()->google_id);
    }

    public function test_an_emailed_sign_in_link_cannot_confirm_a_google_link(): void
    {
        $this->fakeGoogle();
        Notification::fake();
        $customer = User::factory()->withTwoFactor()->create(['email' => 'google-customer@example.test']);
        $this->get(route('google.callback'))->assertRedirect(route('login'));

        $this->post(route('customer.sign-in-link.send'), ['email' => $customer->email])->assertRedirect(route('login'));
        $link = Notification::sent($customer, CustomerSignInLink::class)->sole()->url;
        $this->post($link)->assertRedirect(route('two-factor.login'));
        $this->post(route('two-factor.login.store'), ['recovery_code' => 'recovery-code-1'])->assertRedirect(route('products'));

        $this->assertAuthenticatedAs($customer, 'web');
        $this->assertNull($customer->fresh()->google_id);
    }

    #[DataProvider('unsafeLinks')]
    public function test_google_sign_in_rejects_an_unsafe_account_link(array $claims, array $attributes): void
    {
        $this->fakeGoogle($claims);
        $customer = User::factory()->create(['email' => $claims['email'], ...$attributes]);

        $this->get(route('google.callback'))->assertRedirect(route('login'))
            ->assertSessionMissing('google_sign_in.pending')->assertSessionMissing('google_sign_in.link');
        $this->assertGuest('web');
        $this->assertSame($attributes['google_id'] ?? null, $customer->fresh()->google_id);
    }

    public static function unsafeLinks(): array
    {
        return [
            'unverified Google email' => [['email' => 'google-customer@gmail.com', 'email_verified' => false], []],
            'different Google identity' => [['email' => 'google-customer@gmail.com'], ['google_id' => 'another-google-subject']],
        ];
    }

    private function fakeGoogle(array $claims = []): void
    {
        config([
            'auth.customer_mode' => 'both',
            'services.google.client_id' => 'test-client',
            'services.google.client_secret' => 'test-secret',
            'services.google.redirect' => route('google.callback'),
        ]);

        Socialite::fake('google', GoogleUser::fake([
            'id' => 'verified-google-subject',
            'name' => 'Google Customer',
            'email' => 'google-customer@example.test',
            'email_verified' => true,
            ...$claims,
        ]));
    }
}
