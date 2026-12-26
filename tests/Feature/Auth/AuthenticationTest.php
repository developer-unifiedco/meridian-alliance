<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use Laravel\Fortify\Features;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_screen_can_be_rendered()
    {
        $response = $this->get(route('login'));

        $response->assertOk();
    }

    public function test_users_can_authenticate_using_the_login_screen()
    {
        $user = User::factory()->create();

        $response = $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));
    }

    public function test_signing_in_from_the_homepage_account_link_returns_to_the_homepage(): void
    {
        $user = User::factory()->create();

        $this->withSession(['url.intended' => route('customer.profile.show')])
            ->from(route('home'))->get(route('customer.account'))
            ->assertRedirect(route('login'))->assertSessionHas('url.intended', '/');
        $this->get(route('login'))->assertOk();
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password'])
            ->assertRedirect(route('home'));

        $this->assertAuthenticatedAs($user);
        $this->get(route('customer.account'))->assertRedirect(route('customer.profile.show'));
    }

    public function test_an_intentional_visit_to_the_protected_profile_still_opens_it_after_sign_in(): void
    {
        $user = User::factory()->create();

        $this->from(route('home'))->get(route('customer.profile.show'))
            ->assertRedirect(route('login'));
        $this->get(route('login'))->assertOk();
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password'])
            ->assertRedirect(route('customer.profile.show'));
    }

    public function test_the_account_link_on_the_login_page_preserves_a_pending_checkout(): void
    {
        $this->withSession(['url.intended' => route('checkout.show')])
            ->from(route('login'))->get(route('customer.account'))
            ->assertRedirect(route('login'))
            ->assertSessionHas('url.intended', route('checkout.show'))
            ->assertSessionMissing('customer_sign_in.storefront_intended');
    }

    /* @chisel-2fa */
    public function test_users_with_two_factor_enabled_are_redirected_to_two_factor_challenge()
    {
        $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

        Features::twoFactorAuthentication([
            'confirm' => true,
            'confirmPassword' => true,
        ]);

        $user = User::factory()->withTwoFactor()->create();

        $response = $this->post(route('login'), [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $response->assertRedirect(route('two-factor.login'));
        $response->assertSessionHas('login.id', $user->id);
        $this->assertGuest();
    }
    /* @end-chisel-2fa */

    public function test_users_can_not_authenticate_with_invalid_password()
    {
        $user = User::factory()->create();

        $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'wrong-password',
        ]);

        $this->assertGuest();
    }

    public function test_users_can_logout()
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->post(route('logout'));

        $response->assertRedirect(route('home'));

        $this->assertGuest();
    }

    public function test_users_are_rate_limited()
    {
        $user = User::factory()->create();

        RateLimiter::increment(md5('login'.implode('|', [$user->email, '127.0.0.1'])), amount: 5);

        $response = $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'wrong-password',
        ]);

        $response->assertTooManyRequests();
    }
}
