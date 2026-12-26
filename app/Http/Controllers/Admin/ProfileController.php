<?php

namespace App\Http\Controllers\Admin;

use App\Concerns\PasswordValidationRules;
use App\Http\Controllers\Controller;
use App\Models\Admin;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

final class ProfileController extends Controller
{
    use PasswordValidationRules;

    public function edit(Request $request): Response
    {
        $admin = $this->admin($request);

        return Inertia::render('admin/profile', [
            'profile' => [...$admin->only('name', 'email'), 'avatarUrl' => $admin->avatarUrl()],
            'status' => $request->session()->get('admin_profile_status'),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $admin = $this->admin($request);
        if (is_string($email = $request->input('email'))) {
            $request->merge(['email' => Str::lower($email)]);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique(Admin::class)->ignore($admin)],
            'current_password' => ['nullable', 'string'],
        ]);

        try {
            DB::transaction(function () use ($admin, $data): void {
                $current = $this->lockAdmin($admin);
                if ($current->email !== $data['email']) {
                    $this->verifyPassword($current, $data['current_password'] ?? '');
                    Password::broker('admins')->deleteToken($current);
                }

                $current->update(['name' => $data['name'], 'email' => $data['email']]);
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'An admin account already uses this email address.']);
        }

        return $this->saved('Profile details saved.');
    }

    public function updatePassword(Request $request): RedirectResponse
    {
        $admin = $this->admin($request);
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => [...$this->passwordRules(), 'different:current_password'],
        ]);

        $current = DB::transaction(function () use ($admin, $data): Admin {
            $current = $this->lockAdmin($admin);
            $this->verifyPassword($current, $data['current_password']);
            $current->password = Hash::make($data['password']);
            $current->setRememberToken(Str::random(60));
            $current->save();
            Password::broker('admins')->deleteToken($current);

            return $current;
        }, attempts: 3);

        Auth::guard('admin')->setUser($current);
        $request->session()->regenerate(true);

        return $this->saved('Password changed.');
    }

    public function showAvatar(Request $request): StreamedResponse
    {
        $path = $this->admin($request)->avatar_path;
        abort_unless($path, 404);
        $disk = $this->avatarDiskFor($path);
        abort_unless($disk->exists($path), 404);

        return $disk->response($path, headers: [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function updateAvatar(Request $request): RedirectResponse
    {
        $admin = $this->admin($request);
        $data = $request->validate([
            'avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048', 'dimensions:max_width=2400,max_height=2400'],
        ]);

        $disk = Config::string('filesystems.admin_avatars_disk');
        $path = $data['avatar']->store('admin-avatars', $disk);
        if ($path === false) {
            throw ValidationException::withMessages(['avatar' => 'The photo could not be uploaded. Try again.']);
        }

        try {
            $previous = $this->replaceAvatar($admin, $path);
        } catch (Throwable $exception) {
            Storage::disk($disk)->delete($path);

            throw $exception;
        }
        if ($previous) {
            $this->avatarDiskFor($previous)->delete($previous);
        }

        return $this->saved('Profile photo updated.');
    }

    public function deleteAvatar(Request $request): RedirectResponse
    {
        $path = $this->replaceAvatar($this->admin($request), null);
        if ($path) {
            $this->avatarDiskFor($path)->delete($path);
        }

        return $this->saved('Profile photo removed.');
    }

    private function avatarDiskFor(string $path): FilesystemAdapter
    {
        $name = Config::string('filesystems.admin_avatars_disk');
        $disk = Storage::disk($name);

        return $name === 'local' || $disk->exists($path) ? $disk : Storage::disk('local');
    }

    private function replaceAvatar(Admin $admin, ?string $path): ?string
    {
        return DB::transaction(function () use ($admin, $path): ?string {
            $current = $this->lockAdmin($admin);
            $previous = $current->avatar_path;
            $current->forceFill(['avatar_path' => $path])->save();

            return $previous;
        }, attempts: 3);
    }

    private function verifyPassword(Admin $admin, #[\SensitiveParameter] string $password): void
    {
        if (! Hash::check($password, $admin->getAuthPassword())) {
            throw ValidationException::withMessages(['current_password' => 'Enter your current password.']);
        }
    }

    private function admin(Request $request): Admin
    {
        $admin = $request->user('admin');
        abort_unless($admin instanceof Admin && $admin->is_active, 403);

        return $admin;
    }

    private function lockAdmin(Admin $admin): Admin
    {
        return Admin::query()->where('is_active', true)->lockForUpdate()->findOrFail($admin->id);
    }

    private function saved(string $status): RedirectResponse
    {
        return to_route('admin.profile.edit', status: 303)->with('admin_profile_status', $status);
    }
}
