<?php

namespace App\Http\Controllers;

use App\Http\Responses\CustomerSignInPrompt;
use App\Models\User;
use App\Support\CustomerDelivery;
use App\Support\CustomerGoogleLink;
use App\Support\CustomerPhone;
use App\Support\DeliveryAddressData;
use App\Support\DeliveryCountries;
use App\Support\ShoppingCountry;
use Exception;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Laravel\Fortify\Events\TwoFactorAuthenticationChallenged;
use Laravel\Fortify\Features;
use Laravel\Socialite\Facades\Socialite;
use Symfony\Component\HttpFoundation\Response;

class GoogleSignInController extends Controller
{
    private const string PENDING = 'google_sign_in.pending';

    private const string DESTINATION = 'google_sign_in.destination';

    private const string EMAIL_CONFLICT = 'This email is already registered. Sign in with your existing method or contact support.';

    public static function configured(): bool
    {
        return self::enabled()
            && class_exists(Socialite::class)
            && filled(config('services.google.client_id'))
            && filled(config('services.google.client_secret'))
            && filled(config('services.google.redirect'));
    }

    public static function enabled(): bool
    {
        return in_array(config('auth.customer_mode'), ['google', 'both'], true);
    }

    public function redirect(Request $request): RedirectResponse
    {
        abort_unless(self::enabled(), 404);
        $request->session()->forget('google_sign_in');
        $request->session()->put('google_sign_in.source', $request->query('from') === 'register' ? 'register' : 'login');

        if (! self::configured()) {
            return $this->failure($request, 'Google sign-in is currently unavailable.');
        }

        CustomerSignInPrompt::rememberStorefrontPage($request);
        $request->session()->put(self::DESTINATION, CustomerSignInPrompt::intendedPath($request));

        return Socialite::driver('google')->enablePKCE()->redirect();
    }

    public function callback(Request $request): RedirectResponse
    {
        abort_unless(self::enabled(), 404);

        if (! self::configured()) {
            return $this->failure($request, 'Google sign-in is currently unavailable.');
        }

        try {
            $profile = Socialite::driver('google')->enablePKCE()->user();
        } catch (Exception) {
            return $this->failure($request, 'Google sign-in could not be completed. Please try again.');
        }

        $subject = (string) $profile->getId();
        $email = Str::lower(trim((string) $profile->getEmail()));
        $claims = $profile->getRaw();
        if ($subject === '' || strlen($subject) > 255 || strlen($email) > 255
            || ! filter_var($email, FILTER_VALIDATE_EMAIL)
            || ! in_array($claims['email_verified'] ?? null, [true, 'true'], true)) {
            return $this->failure($request, 'Choose a Google account with a verified email address.');
        }

        $destination = $request->session()->get(self::DESTINATION)
            ?? CustomerSignInPrompt::intendedPath($request)
            ?? route('products', absolute: false);
        $user = User::where('google_id', $subject)->useWritePdo()->first();
        if (! $user) {
            $matches = User::whereRaw('LOWER(email) = ?', [$email])->useWritePdo()->limit(2)->get();
            if ($matches->isNotEmpty()) {
                $customer = $matches->count() === 1 ? $matches->first() : null;
                if (! $customer || ($customer->google_id !== null && $customer->google_id !== $subject)) {
                    return $this->failure($request, self::EMAIL_CONFLICT);
                }

                $hostedDomain = $claims['hd'] ?? null;
                $googleHostsEmail = str_ends_with($email, '@gmail.com') || (is_string($hostedDomain) && filled($hostedDomain));
                if ($customer->google_id === $subject) {
                    $user = $customer;
                } elseif ($googleHostsEmail && $customer->hasVerifiedEmail()) {
                    $user = CustomerGoogleLink::attach($customer, $subject, $email, requireVerifiedEmail: true);
                } elseif (config('auth.customer_mode') === 'both') {
                    CustomerGoogleLink::start($request, $customer, $subject, $email, $destination);

                    return to_route('login', status: 303);
                }

                if ($user === null) {
                    return $this->failure($request, self::EMAIL_CONFLICT);
                }
            }
        }

        if ($user && ($user->google_linked_at !== null || ! CustomerDelivery::needsAddress($user))) {
            return $this->signIn($request, $user, intended: $destination);
        }

        $request->session()->regenerate(true);
        $request->session()->put(self::PENDING, [
            'subject' => $subject,
            'name' => Str::limit(trim((string) $profile->getName()) ?: $email, 255, ''),
            'email' => $email,
            'destination' => $destination,
            'attempt' => Str::random(40),
            'expires_at' => now()->addMinutes(30)->timestamp,
        ]);

        return to_route('google.delivery', status: 303);
    }

    public function delivery(Request $request): Response
    {
        $pending = $this->pending($request);
        if (! $pending) {
            return $this->failure($request, 'Your Google sign-in expired. Please start again.');
        }

        $customer = User::where('google_id', $pending['subject'])->first();
        $checkoutCountry = $request->session()->get('checkout.country_code');
        $restart = $request->session()->get('google_sign_in.source');

        return Inertia::render('auth/google-sign-up', [
            'customer' => $customer?->only(['name', 'email']) ?? ['name' => $pending['name'], 'email' => $pending['email']],
            ...CustomerDelivery::formData($customer, ShoppingCountry::fromRequest($request)->current?->code, $checkoutCountry),
            'googleSignup' => [
                'attempt' => $pending['attempt'],
                'saveUrl' => route('google.delivery.save', absolute: false),
                'newCustomer' => $customer === null,
                'restartUrl' => route('google.redirect', $restart === 'register' ? ['from' => 'register'] : [], false),
                'checkoutCountry' => $checkoutCountry === null ? null : [
                    'code' => $checkoutCountry,
                    'name' => DeliveryCountries::name($checkoutCountry),
                ],
            ],
        ])->toResponse($request)->header('Cache-Control', 'private, no-store');
    }

    public function saveDelivery(Request $request): RedirectResponse
    {
        $pending = $this->pending($request);
        $attempt = $request->input('attempt');
        if (! $pending || ! is_string($attempt) || ! hash_equals($pending['attempt'], $attempt)) {
            if ($pending) {
                return to_route('google.delivery', status: 303);
            }

            return $this->failure($request, 'Your Google sign-in expired. Please start again.');
        }

        $input = $request->all();
        $country = CustomerDelivery::country($input);
        $owner = User::where('google_id', $pending['subject'])->first();
        $data = $request->validate(CustomerDelivery::rules($country, $input, $owner), DeliveryAddressData::messages(), [
            'country_code' => 'country',
            'delivery_area_key' => 'delivery area',
        ]);
        assert($country !== null);

        try {
            $user = DB::transaction(function () use ($pending, $country, $data): User {
                $customer = User::where('google_id', $pending['subject'])->lockForUpdate()->first();
                if ($customer && ! CustomerDelivery::needsAddress($customer)) {
                    return $customer;
                }

                $customer ??= User::query()->forceCreate([
                    'google_id' => $pending['subject'],
                    'name' => $pending['name'],
                    'email' => $pending['email'],
                    'email_verified_at' => now(),
                    'password' => Str::random(64),
                    'registration_country' => $country->code,
                ]);
                CustomerDelivery::save($customer, $country, $data);

                return $customer;
            });
        } catch (UniqueConstraintViolationException $error) {
            $owner = User::where('google_id', $pending['subject'])->first();
            CustomerPhone::rejectIfRegistered($data['phone'], $owner);
            if ($owner) {
                return $this->failure($request, 'Please sign in again to finish setting up your account.');
            }
            if (User::whereRaw('LOWER(email) = ?', [$pending['email']])->exists()) {
                return $this->failure($request, self::EMAIL_CONFLICT);
            }

            throw $error;
        }

        return $this->signIn($request, $user, $user->profile_country, $pending['destination'] ?? null);
    }

    private function pending(Request $request): ?array
    {
        abort_unless(self::enabled(), 404);
        $pending = $request->session()->get(self::PENDING);

        return $pending && $pending['expires_at'] > now()->timestamp ? $pending : null;
    }

    private function signIn(Request $request, User $user, ?string $deliveryCountry = null, ?string $intended = null): RedirectResponse
    {
        $request->session()->forget(['customer_sign_in', 'google_sign_in', 'login.id', 'login.remember']);

        if ($intended !== null) {
            $request->session()->put('url.intended', $intended);
        }

        if (Features::enabled(Features::twoFactorAuthentication()) && $user->hasEnabledTwoFactorAuthentication()) {
            $request->session()->regenerate(true);
            $request->session()->put(['login.id' => $user->id, 'login.remember' => false]);
            TwoFactorAuthenticationChallenged::dispatch($user);

            return to_route('two-factor.login', status: 303);
        }

        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        $destination = redirect()->intended(route('products'), 303);

        if ($deliveryCountry && ! $request->session()->has('checkout.number')
            && ShoppingCountry::fromRequest($request)->available->contains('code', $deliveryCountry)) {
            $destination->withCookie(cookie(ShoppingCountry::COOKIE, $deliveryCountry, 60 * 24 * 365));
        }

        return $destination;
    }

    private function failure(Request $request, string $message): RedirectResponse
    {
        $request->session()->forget([self::PENDING, self::DESTINATION]);
        if ($request->session()->pull('google_sign_in.source') === 'register' && Route::has('register')
            && config('auth.customer_mode') === 'both') {
            return to_route('register')->with('googleSignInError', $message);
        }

        return CustomerSignInPrompt::show($request, $message);
    }
}
