<?php

namespace App\Http\Controllers;

use App\Http\Responses\CustomerSignInPrompt;
use App\Jobs\SendCustomerSignInLink;
use App\Models\User;
use Illuminate\Auth\Events\Verified;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Laravel\Fortify\Events\TwoFactorAuthenticationChallenged;
use Laravel\Fortify\Features;
use Laravel\Fortify\Fortify;
use Symfony\Component\HttpFoundation\Response;

final class CustomerSignInLinkController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $this->ensureEnabled();
        $data = $request->validate(['email' => ['required', 'string', 'email:rfc', 'max:255']]);
        $destination = CustomerSignInPrompt::intendedPath($request);

        SendCustomerSignInLink::dispatch(Str::lower($data['email']), $destination);

        return to_route('login', status: 303)->with('signInLinkStatus', 'If there’s an account for that email, you’ll receive a sign-in link. It expires in 15 minutes.');
    }

    public function show(Request $request, string $token): Response
    {
        $this->ensureEnabled();
        if (! URL::hasValidSignature($request, absolute: false)) {
            return $this->invalidLink();
        }

        $link = $this->activeLink($token)->first();
        if (! $link) {
            return $this->invalidLink();
        }

        return Inertia::render('auth/confirm-sign-in-link', [
            'email' => $link->email,
            'confirmUrl' => $request->getRequestUri(),
        ])->toResponse($request)->withHeaders([
            'Cache-Control' => 'private, no-store',
            'Referrer-Policy' => 'no-referrer',
        ]);
    }

    public function redeem(Request $request, string $token): RedirectResponse
    {
        $this->ensureEnabled();
        if (! URL::hasValidSignature($request, absolute: false)) {
            return $this->invalidLink();
        }

        $result = DB::transaction(function () use ($token): ?array {
            $active = $this->activeLink($token);
            $link = (clone $active)->lockForUpdate()->first();
            if (! $link) {
                return null;
            }

            $customer = User::query()->lockForUpdate()->find($link->user_id);
            if (! $customer || $customer->email !== $link->email || ! $active->update(['used_at' => now()])) {
                return null;
            }

            $verified = ! $customer->hasVerifiedEmail() && $customer->markEmailAsVerified();

            return [$customer, $link->destination, $verified];
        });

        if (! $result) {
            return $this->invalidLink();
        }

        [$customer, $destination, $verified] = $result;
        if ($verified) {
            event(new Verified($customer));
        }

        $request->session()->regenerate();
        if (! $request->session()->has('url.intended') && is_string($destination)) {
            $request->session()->put('url.intended', $destination);
        }

        if (Features::enabled(Features::twoFactorAuthentication()) && $customer->hasEnabledTwoFactorAuthentication()) {
            $request->session()->put(['login.id' => $customer->id, 'login.remember' => false]);
            TwoFactorAuthenticationChallenged::dispatch($customer);

            return to_route('two-factor.login', status: 303);
        }

        Auth::guard('web')->login($customer);
        $request->session()->forget('customer_sign_in');

        return redirect()->intended(Fortify::redirects('login'), 303);
    }

    private function activeLink(string $token): Builder
    {
        return DB::table('customer_sign_in_links')->useWritePdo()->where('token_hash', hash('sha256', $token))
            ->whereNull('used_at')->where('expires_at', '>', now());
    }

    private function ensureEnabled(): void
    {
        abort_unless(in_array(config('auth.customer_mode'), ['local', 'both'], true), 404);
    }

    private function invalidLink(): RedirectResponse
    {
        return to_route('login', status: 303)
            ->with('signInLinkError', 'This sign-in link is invalid, expired or already used. Request a new one.')
            ->withHeaders(['Cache-Control' => 'private, no-store', 'Referrer-Policy' => 'no-referrer']);
    }
}
