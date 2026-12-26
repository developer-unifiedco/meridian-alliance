<?php

namespace App\Http\Controllers\Admin;

use App\Concerns\PasswordValidationRules;
use App\Http\Controllers\Controller;
use App\Models\Admin;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as HttpResponse;

final class PasswordResetController extends Controller
{
    use PasswordValidationRules;

    public function requestLink(Request $request): Response
    {
        return Inertia::render('admin/forgot-password', ['status' => $request->session()->get('admin_password_status')]);
    }

    public function sendLink(Request $request): RedirectResponse
    {
        $data = $request->validate(['email' => ['required', 'string', 'email', 'max:255']]);
        Password::broker('admins')->sendResetLink(['email' => Str::lower($data['email']), 'is_active' => true]);

        return to_route('admin.password.request', status: 303)->with(
            'admin_password_status',
            'If an active staff account uses that email address, you’ll receive a password reset link.',
        );
    }

    public function edit(Request $request, string $token): HttpResponse
    {
        $email = $request->query('email');
        $response = Inertia::render('admin/reset-password', [
            'email' => is_string($email) ? $email : '',
            'token' => $token,
        ])->toResponse($request);
        $response->headers->set('Referrer-Policy', 'no-referrer');
        $response->headers->set('Cache-Control', 'private, no-store');

        return $response;
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => $this->passwordRules(),
        ]);
        $data['email'] = Str::lower($data['email']);

        $status = DB::transaction(function () use ($data): string {
            Admin::query()->where('email', $data['email'])->lockForUpdate()->first(['id']);

            return Password::broker('admins')->reset([...$data, 'is_active' => true], function (Admin $admin, #[\SensitiveParameter] string $password): void {
                $admin->password = Hash::make($password);
                $admin->setRememberToken(Str::random(60));
                $admin->save();

                DB::afterCommit(fn () => event(new PasswordReset($admin)));
            });
        }, attempts: 3);

        if ($status !== Password::PASSWORD_RESET) {
            return back(303)->withErrors(['email' => 'This reset link is invalid or has expired. Request a new link.']);
        }

        return to_route('admin.login', status: 303)->with('admin_password_status', 'Password reset. Sign in with your new password.');
    }
}
