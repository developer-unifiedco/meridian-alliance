<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Notifications\CustomerSignInLink;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CustomerSignInLinkTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_returns_to_the_storefront_page_that_opened_it(): void
    {
        $customer = User::factory()->create();
        $previous = '/shop?category=fruit-jellies';
        $this->get(route('login'))->assertSessionHas('url.intended', '/products');
        $this->withHeader('referer', url($previous))->get(route('login'))->assertOk()->assertSessionHas('url.intended', $previous);
        $this->post(route('login.store'), ['email' => $customer->email, 'password' => 'password'])
            ->assertRedirect($previous);
    }

    public function test_an_email_link_requires_confirmation_and_can_only_be_used_once(): void
    {
        $customer = User::factory()->unverified()->create();
        $this->withSession(['url.intended' => '/checkout']);
        $link = $this->emailLink($customer);

        $this->get($link)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('auth/confirm-sign-in-link')->where('email', $customer->email));
        $this->assertGuest();
        $this->assertNull(DB::table('customer_sign_in_links')->sole()->used_at);
        $this->post($link)->assertRedirect('/checkout');
        $this->assertAuthenticatedAs($customer);
        $this->assertTrue($customer->fresh()->hasVerifiedEmail());
        $this->assertNotNull(DB::table('customer_sign_in_links')->sole()->used_at);

        $this->post(route('logout'));
        $this->post($link)->assertRedirect(route('login'))->assertSessionHas('signInLinkError');
        $this->assertGuest();
    }

    public function test_expired_or_altered_email_links_cannot_authenticate(): void
    {
        $link = $this->emailLink(User::factory()->create());
        $this->post($link.'&extra=1')->assertRedirect(route('login'))->assertSessionHas('signInLinkError');
        $this->travel(16)->minutes();
        $this->post($link)->assertRedirect(route('login'))->assertSessionHas('signInLinkError');
        $this->assertGuest();
        $this->assertNull(DB::table('customer_sign_in_links')->sole()->used_at);
    }

    public function test_emailed_links_keep_two_factor_authentication_in_place(): void
    {
        $customer = User::factory()->withTwoFactor()->create();
        $link = $this->emailLink($customer);
        $this->post($link)->assertRedirect(route('two-factor.login'))->assertSessionHas('login.id', $customer->id);
        $this->assertGuest();
    }

    public function test_unknown_email_gets_the_same_response(): void
    {
        Notification::fake();
        config(['queue.default' => 'sync', 'auth.customer_mode' => 'both']);
        $this->post(route('customer.sign-in-link.send'), ['email' => 'unknown@example.test'])
            ->assertRedirect(route('login'))->assertSessionHas('signInLinkStatus');
        Notification::assertNothingSent();
        $this->assertDatabaseEmpty('customer_sign_in_links');
    }

    private function emailLink(User $customer): string
    {
        Notification::fake();
        config(['queue.default' => 'sync', 'auth.customer_mode' => 'both']);
        $this->post(route('customer.sign-in-link.send'), ['email' => $customer->email])
            ->assertRedirect(route('login'))->assertSessionHas('signInLinkStatus');
        Notification::assertSentTo($customer, CustomerSignInLink::class);

        return Notification::sent($customer, CustomerSignInLink::class)->sole()->url;
    }
}
