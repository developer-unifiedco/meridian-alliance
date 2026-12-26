<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;
use Tests\TestCase;

class CustomerPhoneTest extends TestCase
{
    use RefreshDatabase;

    public function test_google_sign_in_can_retry_with_a_different_mobile_number(): void
    {
        User::factory()->create(['phone' => '+97455555555']);
        config([
            'auth.customer_mode' => 'both',
            'services.google.client_id' => 'test-client',
            'services.google.client_secret' => 'test-secret',
            'services.google.redirect' => route('google.callback'),
        ]);
        Socialite::fake('google', GoogleUser::fake([
            'id' => 'google-mobile-customer',
            'name' => 'Google Customer',
            'email' => 'google-mobile@example.test',
            'email_verified' => true,
        ]));

        $delivery = route('google.delivery');
        $this->withSession(['url.intended' => route('checkout.show')])
            ->get(route('google.callback'))->assertRedirect($delivery);

        $details = [
            'attempt' => session('google_sign_in.pending.attempt'),
            'phone' => '+97455555555',
            'country_code' => 'QA',
            'city' => 'Doha',
            'zone_number' => '61',
            'street_number' => '123',
            'building_number' => '15',
            'profile_consent' => true,
        ];

        $this->from($delivery)->post(route('google.delivery.save'), $details)
            ->assertRedirect($delivery)
            ->assertSessionHasErrors(['phone' => 'This mobile number is already registered to another account. Enter a different number.'])
            ->assertSessionHas('google_sign_in.pending.attempt', $details['attempt']);
        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['email' => 'google-mobile@example.test']);
        $this->assertDatabaseCount('user_addresses', 0);

        $this->from($delivery)->post(route('google.delivery.save'), [...$details, 'phone' => '+974 (5555) 5555'])
            ->assertSessionHasErrors('phone')
            ->assertSessionHas('google_sign_in.pending.attempt', $details['attempt']);

        $this->post(route('google.delivery.save'), [...$details, 'phone' => '+97455555556'])
            ->assertRedirect(route('checkout.show'));

        $customer = User::query()->where('email', 'google-mobile@example.test')->sole();
        $this->assertAuthenticatedAs($customer);
        $this->assertSame('+97455555556', $customer->phone);
        $this->assertSame('+97455555556', $customer->addresses()->sole()->phone);
    }

    public function test_a_customer_can_keep_their_mobile_number_but_cannot_claim_another_accounts_number(): void
    {
        User::factory()->create(['phone' => '+974 5555-5555']);
        $customer = User::factory()->create(['phone' => '+97455555556']);
        $profile = route('customer.profile.show');
        $details = [
            'name' => 'Updated Customer',
            'phone' => '+97455555555',
            'profile_country' => 'QA',
            'profile_area' => 'Doha',
            'profile_consent' => true,
        ];

        $this->actingAs($customer)->from($profile)->put(route('customer.profile.update'), $details)
            ->assertRedirect($profile)
            ->assertSessionHasErrors('phone');
        $this->assertSame('+97455555556', $customer->fresh()->phone);

        $this->put(route('customer.profile.update'), [...$details, 'phone' => '+974 5555-5556'])
            ->assertRedirect($profile)
            ->assertSessionHasNoErrors();
        $this->assertSame('Updated Customer', $customer->fresh()->name);
        $this->assertSame('+974 5555-5556', $customer->fresh()->phone);
    }
}
