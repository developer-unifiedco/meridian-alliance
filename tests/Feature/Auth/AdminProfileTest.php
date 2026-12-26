<?php

namespace Tests\Feature\Auth;

use App\Models\Admin;
use App\Models\User;
use App\Notifications\AdminPasswordReset;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_an_active_admin_can_edit_their_own_profile(): void
    {
        $admin = $this->admin();
        $other = $this->admin('another@example.test');
        $this->actingAs(User::factory()->create(), 'web')->get('/admin/profile')->assertRedirect(route('admin.login'));
        $this->actingAs($admin, 'admin')->get('/admin/profile')->assertInertia(fn (Assert $page) => $page
            ->component('admin/profile')->where('profile.name', 'Staff Member')->where('profile.avatarUrl', null)
            ->missing('auth.admin.password')->missing('auth.admin.avatar_path'));

        $payload = ['name' => 'Updated Staff', 'email' => $admin->email, 'id' => $other->id];
        $this->patch('/admin/profile', $payload)->assertRedirect('/admin/profile');
        $this->assertSame('Updated Staff', $admin->fresh()->name);
        $this->assertSame('Staff Member', $other->fresh()->name);
        $this->patchJson('/admin/profile', [...$payload, 'email' => $other->email])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->patchJson('/admin/profile', [...$payload, 'email' => 'updated@example.test'])
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');

        $token = Password::broker('admins')->createToken($admin);
        $this->patch('/admin/profile', [...$payload, 'email' => 'UPDATED@example.test', 'current_password' => 'original-pass'])
            ->assertRedirect('/admin/profile')->assertSessionHasNoErrors();
        $this->assertSame('updated@example.test', $admin->fresh()->email);
        $this->assertFalse(Password::broker('admins')->tokenExists($admin, $token));
        $other->update(['is_active' => false]);
        $this->actingAs($other, 'admin')->withSession(['password_hash_admin' => $other->password]);
        $this->get('/admin/profile')->assertForbidden();
    }

    public function test_admin_can_change_their_password_and_revoke_an_outstanding_reset_link(): void
    {
        $admin = $this->admin();
        $token = Password::broker('admins')->createToken($admin);
        $data = ['password' => 'new-admin-pass', 'password_confirmation' => 'new-admin-pass'];
        $this->actingAs($admin, 'admin')->putJson('/admin/profile/password', [...$data, 'current_password' => 'incorrect'])
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->put('/admin/profile/password', [...$data, 'current_password' => 'original-pass'])
            ->assertRedirect('/admin/profile')->assertSessionHasNoErrors();
        $this->get('/admin/profile')->assertOk();
        $this->assertTrue(Hash::check('new-admin-pass', $admin->fresh()->password));
        $this->assertFalse(Password::broker('admins')->tokenExists($admin, $token));
    }

    public function test_admin_can_upload_replace_and_remove_a_private_profile_photo(): void
    {
        Storage::fake('local');
        $admin = $this->admin();
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/f70AAAAASUVORK5CYII=');
        $this->actingAs($admin, 'admin');
        $this->postJson('/admin/profile/avatar', ['avatar' => UploadedFile::fake()->createWithContent('invalid.png', 'not an image')])
            ->assertUnprocessable()->assertJsonValidationErrors('avatar');
        $this->post('/admin/profile/avatar', ['avatar' => UploadedFile::fake()->createWithContent('portrait.png', $png)])
            ->assertRedirect('/admin/profile')->assertSessionHasNoErrors();
        $first = $admin->fresh()->avatar_path;
        Storage::disk('local')->assertExists($first);
        $this->actingAs($admin->fresh(), 'admin');
        $this->get('/admin/profile')->assertInertia(fn (Assert $page) => $page
            ->where('auth.admin.avatar_url', $admin->fresh()->avatarUrl()));
        $this->get('/admin/profile/avatar')->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');

        $other = $this->admin('another@example.test');
        $this->actingAs($other, 'admin')->withSession(['password_hash_admin' => $other->password])
            ->get($admin->fresh()->avatarUrl())->assertNotFound();
        $this->actingAs($admin->fresh(), 'admin')->withSession(['password_hash_admin' => $admin->password])
            ->post('/admin/profile/avatar', ['avatar' => UploadedFile::fake()->createWithContent('new.png', $png)])
            ->assertRedirect('/admin/profile');
        Storage::disk('local')->assertMissing($first);
        $second = $admin->fresh()->avatar_path;
        Storage::disk('local')->assertExists($second);
        $this->delete('/admin/profile/avatar')->assertRedirect('/admin/profile');
        Storage::disk('local')->assertMissing($second);
        $this->assertNull($admin->fresh()->avatar_path);
    }

    public function test_profile_photos_use_the_private_commerce_disk_when_configured(): void
    {
        Storage::fake('local');
        Storage::fake('commerce_admin_avatars');
        config(['filesystems.admin_avatars_disk' => 'commerce_admin_avatars']);

        $admin = $this->admin();
        $oldPath = 'admin-avatars/legacy.png';
        Storage::disk('local')->put($oldPath, 'Existing avatar');
        $admin->forceFill(['avatar_path' => $oldPath])->save();
        $this->actingAs($admin, 'admin')->get('/admin/profile/avatar')->assertOk();

        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/f70AAAAASUVORK5CYII=');
        $this->post('/admin/profile/avatar', ['avatar' => UploadedFile::fake()->createWithContent('portrait.png', $png)])
            ->assertRedirect('/admin/profile')->assertSessionHasNoErrors();
        $newPath = $admin->fresh()->avatar_path;
        Storage::disk('commerce_admin_avatars')->assertExists($newPath);
        Storage::disk('local')->assertMissing([$oldPath, $newPath]);

        $this->actingAs($admin->fresh(), 'admin')->get('/admin/profile/avatar')
            ->assertOk()->assertHeader('Cache-Control', 'no-store, private');
        $this->delete('/admin/profile/avatar')->assertRedirect('/admin/profile');
        Storage::disk('commerce_admin_avatars')->assertMissing($newPath);
    }

    public function test_staff_password_recovery_uses_a_separate_single_use_token(): void
    {
        Notification::fake();
        $admin = $this->admin();
        $customer = User::factory()->create(['email' => $admin->email]);
        $customerPassword = $customer->password;
        $signature = Auth::guard('admin')->hashPasswordForCookie($admin->password);
        $customerToken = Password::broker('users')->createToken($customer);
        $this->get('/admin/forgot-password')->assertInertia(fn (Assert $page) => $page->component('admin/forgot-password'));
        $this->post('/admin/forgot-password', ['email' => strtoupper($admin->email)])->assertRedirect('/admin/forgot-password');
        $notification = Notification::sent($admin, AdminPasswordReset::class)->sole();
        $token = $notification->token;
        $this->assertStringContainsString('/admin/reset-password/', $notification->toMail($admin)->actionUrl);
        $this->get(route('admin.password.reset', ['token' => $token, 'email' => $admin->email]))
            ->assertHeader('Referrer-Policy', 'no-referrer')
            ->assertInertia(fn (Assert $page) => $page->component('admin/reset-password')->where('email', $admin->email));
        $data = ['email' => $admin->email, 'password' => 'reset-admin-pass', 'password_confirmation' => 'reset-admin-pass'];
        $this->post('/admin/reset-password', [...$data, 'token' => $customerToken])->assertSessionHasErrors('email');
        $this->post('/admin/reset-password', [...$data, 'token' => $token])->assertRedirect('/admin/login');
        $this->assertGuest('admin');
        $this->assertTrue(Hash::check('reset-admin-pass', $admin->fresh()->password));
        $this->assertSame($customerPassword, $customer->fresh()->password);
        $this->assertTrue(Password::broker('users')->tokenExists($customer, $customerToken));
        $this->post('/admin/reset-password', [...$data, 'token' => $token])->assertSessionHasErrors('email');
        $this->actingAs($admin->fresh(), 'admin')->withSession(['password_hash_admin' => $signature])
            ->get('/admin/profile')->assertRedirect('/admin/login');
    }

    public function test_recovery_gives_the_same_response_for_unknown_and_inactive_staff(): void
    {
        Notification::fake();
        $admin = $this->admin();
        $admin->update(['is_active' => false]);

        $this->post('/admin/forgot-password', ['email' => $admin->email])->assertRedirect('/admin/forgot-password');
        $status = session('admin_password_status');
        $this->post('/admin/forgot-password', ['email' => 'unknown@example.test'])
            ->assertRedirect('/admin/forgot-password')->assertSessionHas('admin_password_status', $status);
        Notification::assertNothingSent();
    }

    private function admin(string $email = 'staff@example.test'): Admin
    {
        return Admin::create(['name' => 'Staff Member', 'email' => $email, 'password' => 'original-pass', 'is_active' => true]);
    }
}
