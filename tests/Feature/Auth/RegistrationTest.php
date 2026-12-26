<?php

namespace Tests\Feature\Auth;

use App\Models\Country;
use App\Models\User;
use App\Support\ShoppingCountry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Laravel\Fortify\Features;
use Tests\TestCase;

class RegistrationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->skipUnlessFortifyHas(Features::registration());
    }

    public function test_registration_screen_can_be_rendered()
    {
        $response = $this->get(route('register'));

        $response->assertOk()->assertInertia(
            fn (AssertableInertia $page) => $page->component('auth/register')
                ->where('registeredEmailMessage', 'This email is already registered.')->missing('countries'),
        );
    }

    public function test_new_users_can_register()
    {
        Country::query()->updateOrCreate(['code' => 'AE'], [
            'currency_code' => 'AED',
            'is_active' => true,
            'delivery_enabled' => true,
        ]);
        $response = $this->withCookie(ShoppingCountry::COOKIE, 'AE')->post(route('register.store'), [
            'name' => 'Test User',
            'email' => 'test@example.test',
            'password' => 'password',
        ]);

        $customer = User::where('email', 'test@example.test')->sole();
        $this->assertAuthenticatedAs($customer);
        $response->assertRedirect(route('dashboard', absolute: false));
        $this->assertDatabaseHas('users', [
            'id' => $customer->id,
            'name' => 'Test User',
            'registration_country' => 'AE',
            'phone' => null,
            'marketing_opted_in_at' => null,
        ]);
        $this->assertDatabaseMissing('user_addresses', ['user_id' => $customer->id]);
    }

    public function test_registration_reports_an_existing_email_under_the_email_field(): void
    {
        User::factory()->create(['email' => 'customer@example.test']);

        $this->from(route('register'))->post(route('register.store'), [
            'name' => 'New Customer',
            'email' => 'CUSTOMER@example.test',
            'password' => 'password',
        ])->assertRedirect(route('register'))
            ->assertSessionHasErrors(['email' => 'This email is already registered.']);

        $this->assertGuest();
    }

    public function test_switching_from_sign_in_to_sign_up_keeps_the_original_storefront_page(): void
    {
        $page = '/shop?category=fruit-jellies&page=2';
        $this->from(url($page))->get(route('customer.account'))->assertRedirect(route('login'));
        $this->get(route('login'))->assertOk();
        $this->from(route('login'))->get(route('register'))->assertOk()->assertSessionHas('url.intended', $page);

        $this->post(route('register.store'), [
            'name' => 'Shop Customer',
            'email' => 'shop@example.test',
            'password' => 'password',
        ])->assertRedirect($page);
    }

    public function test_opening_sign_up_directly_remembers_the_storefront_referrer(): void
    {
        $this->from(route('home'))->get(route('register'))->assertOk()->assertSessionHas('url.intended', '/');

        $this->post(route('register.store'), [
            'name' => 'Homepage Customer',
            'email' => 'homepage@example.test',
            'password' => 'password',
        ])->assertRedirect(route('home'));
    }

    public function test_registration_rejects_a_short_password(): void
    {
        $this->post(route('register.store'), [
            'name' => 'Test User',
            'email' => 'short@example.test',
            'password' => 'short',
        ])->assertSessionHasErrors('password');

        $this->assertDatabaseMissing('users', ['email' => 'short@example.test']);
    }

    public function test_registration_resumes_checkout_without_delivery_details(): void
    {
        $this->withSession(['url.intended' => route('checkout.show')])->post(route('register.store'), [
            'name' => 'Checkout Customer',
            'email' => 'checkout@example.test',
            'password' => 'password',
        ])->assertRedirect(route('checkout.show'));
    }
}
