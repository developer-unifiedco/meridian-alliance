<?php

namespace App\Http\Middleware;

use App\Actions\AdminNavigationCounts;
use App\Chatbot\StorefrontChatSession;
use App\Http\Controllers\GoogleSignInController;
use App\Models\Admin;
use App\Models\ChatbotSettings;
use App\Notifications\CustomerNotifications;
use App\Notifications\CustomerOrderUpdate;
use App\Support\AdminWarehouse;
use App\Support\ShoppingCountry;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\View;
use Inertia\Middleware;
use Symfony\Component\HttpFoundation\Response;

class CommerceInertia extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'commerce.app';

    public function handle(Request $request, Closure $next): Response
    {
        $ssr = config('inertia.ssr.enabled');
        config(['inertia.ssr.enabled' => false]);

        try {
            return parent::handle($request, $next);
        } finally {
            config(['inertia.ssr.enabled' => $ssr]);
        }
    }

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return 'commerce-'.(app('commerce.vite')->manifestHash() ?? 'dev');
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        View::share('appearance', $request->cookie('appearance') ?? 'system');
        $admin = $request->user('admin');
        $isAdmin = $request->is('admin', 'admin/*');
        $storefront = $request->routeIs('products', 'products.show', 'discover', 'catalogue.directory', 'checkout.show', 'customer.*',
            'login', 'register', 'google.delivery', 'password.*', 'verification.*', 'two-factor.login');
        $title = $isAdmin ? 'Meridian Alliance Admin' : 'Meridian Alliance';

        return [
            ...parent::share($request),
            'head' => ["<title data-inertia=\"\">{$title}</title>", '<meta data-inertia="robots" name="robots" content="noindex, nofollow">'],
            'name' => config('app.name'),
            'auth' => [
                'user' => $request->user(),
                'admin' => $admin instanceof Admin
                    ? [...$admin->toArray(), 'avatar_url' => $isAdmin ? $admin->avatarUrl() : null]
                    : null,
                ...($storefront ? ['storefrontChatScope' => fn () => StorefrontChatSession::fromRequest($request)->storageScope()] : []),
            ],
            'adminWarehouse' => fn () => $isAdmin && $admin instanceof Admin && $admin->is_active
                ? AdminWarehouse::fromRequest($request)->toArray()
                : null,
            'adminCounts' => fn () => $isAdmin && $admin instanceof Admin && $admin->is_active
                ? AdminNavigationCounts::forAdmin($admin)
                : null,
            'adminPushPublicKey' => fn () => $isAdmin
                && $admin instanceof Admin && $admin->is_active
                && filled(config('webpush.vapid.private_key'))
                    ? config('webpush.vapid.public_key')
                    : null,
            'googleSignIn' => fn () => [
                'available' => GoogleSignInController::configured(),
                'redirect' => route('google.redirect', absolute: false),
            ],
            ...($storefront ? [
                'shoppingCountry' => fn () => ShoppingCountry::fromRequest($request)->toArray(),
                'chatbot' => ChatbotSettings::storefrontConfig(...),
                'unreadOrderUpdates' => fn () => $request->user('web')?->unreadNotifications()
                    ->where('type', CustomerOrderUpdate::TYPE)->count() ?? 0,
                'unreadNotifications' => fn () => $request->user('web')?->unreadNotifications()
                    ->whereIn('type', CustomerNotifications::TYPES)->count() ?? 0,
            ] : []),
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
