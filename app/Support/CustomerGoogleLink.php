<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;

final class CustomerGoogleLink
{
    private const string PENDING = 'google_sign_in.link';

    public static function start(Request $request, User $customer, string $subject, string $email, string $destination): void
    {
        $request->session()->forget(['google_sign_in', 'login.id', 'login.remember']);
        $request->session()->regenerate(true);
        $request->session()->put([
            'url.intended' => $destination,
            self::PENDING => [
                'user_id' => $customer->id,
                'subject' => $subject,
                'email' => $email,
                'expires_at' => now()->addMinutes(10)->timestamp,
            ],
        ]);
    }

    public static function awaitingPassword(Request $request): bool
    {
        return config('auth.customer_mode') === 'both'
            && $request->session()->get(self::PENDING.'.expires_at', 0) > now()->timestamp;
    }

    public static function recordPasswordChallenge(Request $request, User $user): void
    {
        if ($request->hasSession() && self::awaitingPassword($request)) {
            $request->session()->put(self::PENDING.'.password_confirmed', $request->routeIs('login.store')
                && $request->session()->get(self::PENDING.'.user_id') === $user->id);
        }
    }

    public static function complete(Request $request, bool $afterTwoFactorChallenge): void
    {
        $pending = $request->session()->pull(self::PENDING);
        $customer = $request->user('web');
        if (config('auth.customer_mode') !== 'both' || ! $pending || $pending['expires_at'] <= now()->timestamp
            || ! $customer instanceof User || $pending['user_id'] !== $customer->id
            || ($afterTwoFactorChallenge && empty($pending['password_confirmed']))) {
            return;
        }

        self::attach($customer, $pending['subject'], $pending['email'], requireVerifiedEmail: false);
    }

    public static function attach(User $customer, string $subject, string $email, bool $requireVerifiedEmail): ?User
    {
        try {
            User::whereKey($customer->id)
                ->whereRaw('LOWER(email) = ?', [$email])
                ->whereNull('google_id')
                ->when($requireVerifiedEmail, fn ($query) => $query->whereNotNull('email_verified_at'))
                ->update(['google_id' => $subject, 'google_linked_at' => now()]);
        } catch (UniqueConstraintViolationException) {
            // The Google identity was claimed by a concurrent request.
        }

        return User::whereKey($customer->id)->where('google_id', $subject)->useWritePdo()->first();
    }
}
