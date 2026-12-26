<?php

namespace App\Providers;

/* @chisel-registration */

use App\Actions\CommerceFortify\CreateNewUser;
/* @end-chisel-registration */
use App\Actions\CommerceFortify\ResetUserPassword;
use App\Http\Controllers\GoogleSignInController;
use App\Http\Responses\CustomerRegistered;
use App\Http\Responses\CustomerSignInPrompt;
use App\Http\Responses\GoogleLinkLoginResponse;
use App\Support\CustomerGoogleLink;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\RegisterResponse;
use Laravel\Fortify\Contracts\TwoFactorLoginResponse;
use Laravel\Fortify\Events\TwoFactorAuthenticationChallenged;
use Laravel\Fortify\Features;
use Laravel\Fortify\Fortify;

class CommerceFortifyServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(RegisterResponse::class, CustomerRegistered::class);
        $this->app->extend(LoginResponse::class, fn (LoginResponse $response) => new GoogleLinkLoginResponse($response));
        $this->app->extend(TwoFactorLoginResponse::class, fn (TwoFactorLoginResponse $response) => new GoogleLinkLoginResponse($response));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureActions();
        $this->configureViews();
        $this->configureRateLimiting();

        Event::listen(TwoFactorAuthenticationChallenged::class, function (TwoFactorAuthenticationChallenged $event): void {
            CustomerGoogleLink::recordPasswordChallenge(request(), $event->user);
        });
    }

    /**
     * Configure Fortify actions.
     */
    private function configureActions(): void
    {
        Fortify::resetUserPasswordsUsing(ResetUserPassword::class);
        /* @chisel-registration */
        Fortify::createUsersUsing(CreateNewUser::class);
        /* @end-chisel-registration */
    }

    /**
     * Configure Fortify views.
     */
    private function configureViews(): void
    {
        Fortify::loginView(function (Request $request) {
            if (! in_array(config('auth.customer_mode'), ['local', 'both'], true)) {
                return CustomerSignInPrompt::show($request);
            }

            CustomerSignInPrompt::rememberStorefrontPage($request);

            return Inertia::render('auth/login', [
                'registrationUrl' => Features::enabled(Features::registration()) ? route('register', absolute: false) : null,
                'resetUrl' => Features::enabled(Features::resetPasswords()) ? route('password.request', absolute: false) : null,
                'googleUrl' => GoogleSignInController::configured() ? route('google.redirect', absolute: false) : null,
                'googleEnabled' => GoogleSignInController::enabled(),
                'googleError' => $request->session()->get('googleSignInError'),
                'status' => CustomerGoogleLink::awaitingPassword($request)
                    ? 'Sign in with your existing email and password once to connect Google to your account.'
                    : $request->session()->get('status'),
                'signInLinkStatus' => $request->session()->get('signInLinkStatus'),
                'signInLinkError' => $request->session()->get('signInLinkError'),
            ]);
        });

        Fortify::resetPasswordView(fn (Request $request) => Inertia::render('auth/reset-password', [
            'email' => $request->email,
            'token' => $request->route('token'),
            'passwordRules' => Password::defaults()->toPasswordRulesString(),
        ]));

        Fortify::requestPasswordResetLinkView(fn (Request $request) => Inertia::render('auth/forgot-password', [
            'status' => $request->session()->get('status'),
        ]));

        /* @chisel-email-verification */
        Fortify::verifyEmailView(fn (Request $request) => Inertia::render('auth/verify-email', [
            'status' => $request->session()->get('status'),
        ]));
        /* @end-chisel-email-verification */

        /* @chisel-registration */
        Fortify::registerView(function (Request $request) {
            CustomerSignInPrompt::rememberStorefrontPage($request);

            return Inertia::render('auth/register', [
                'passwordRules' => Password::defaults()->toPasswordRulesString(),
                'registeredEmailMessage' => CreateNewUser::EMAIL_ALREADY_REGISTERED,
                'googleUrl' => GoogleSignInController::configured() ? route('google.redirect', ['from' => 'register'], absolute: false) : null,
                'googleEnabled' => GoogleSignInController::enabled(),
                'googleError' => $request->session()->get('googleSignInError'),
            ]);
        });
        /* @end-chisel-registration */

        /* @chisel-2fa */
        Fortify::twoFactorChallengeView(fn () => Inertia::render('auth/two-factor-challenge'));
        /* @end-chisel-2fa */

        /* @chisel-password-confirmation */
        Fortify::confirmPasswordView(fn () => Inertia::render('auth/confirm-password'));
        /* @end-chisel-password-confirmation */
    }

    /**
     * Configure rate limiting.
     */
    private function configureRateLimiting(): void
    {
        /* @chisel-2fa */
        RateLimiter::for('two-factor', function (Request $request) {
            return Limit::perMinute(5)->by($request->session()->get('login.id'));
        });
        /* @end-chisel-2fa */

        RateLimiter::for('login', function (Request $request) {
            $throttleKey = Str::transliterate(Str::lower($request->input(Fortify::username())).'|'.$request->ip());

            return Limit::perMinute(5)->by($throttleKey);
        });

        RateLimiter::for('sign-in-links', function (Request $request) {
            $input = $request->input('email');
            $email = is_string($input) ? Str::lower(trim($input)) : '';

            return [
                Limit::perMinute(5)->by('ip:'.$request->ip()),
                Limit::perHour(5)->by('email:'.hash('sha256', $email)),
            ];
        });

        /* @chisel-passkeys */
        RateLimiter::for('passkeys', function (Request $request) {
            return Limit::perMinute(10)->by(
                ($request->input('credential.id') ?: $request->session()->getId()).'|'.$request->ip(),
            );
        });
        /* @end-chisel-passkeys */
    }
}
