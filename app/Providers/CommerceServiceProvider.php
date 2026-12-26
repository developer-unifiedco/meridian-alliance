<?php

namespace App\Providers;

use App\Chatbot\ChatClient;
use App\Chatbot\EmbeddingClient;
use App\Chatbot\Gemini\GeminiChatClient;
use App\Chatbot\Gemini\GeminiEmbeddingClient;
use App\Constants\FileDestinations;
use App\Http\Controllers\PublicUploadController;
use App\Http\Middleware\CommerceInertia;
use App\Http\Middleware\ExcludeFromSearch;
use App\Http\Middleware\HandleInertiaRequests;
use App\Models\Admin;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Observers\ProductEmbeddingObserver;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Vite;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class CommerceServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(ChatClient::class, GeminiChatClient::class);
        $this->app->bind(EmbeddingClient::class, GeminiEmbeddingClient::class);
        $hotDirectory = config('app.vite_hot_directory');
        $hotFile = $this->app->isLocal() && is_string($hotDirectory) && $hotDirectory !== ''
            ? $hotDirectory.'/commerce/hot'
            : storage_path('framework/cache/commerce.hot');

        $this->app->singleton('commerce.vite', fn (): Vite => (clone app(Vite::class))
            ->useBuildDirectory('commerce-build')
            ->useHotFile($hotFile));

        $storage = config('commerce-filesystems');

        config([
            'auth.customer_mode' => config('commerce.customer_auth'),
            'auth.guards.admin' => ['driver' => 'session', 'provider' => 'admins'],
            'auth.providers.admins' => ['driver' => 'eloquent', 'model' => Admin::class],
            'auth.passwords.admins' => [
                'provider' => 'admins',
                'table' => 'admin_password_reset_tokens',
                'expire' => 30,
                'throttle' => 60,
            ],
            'services.google' => array_filter(config('commerce.google'), fn ($value) => filled($value))
                + config('services.google', []),
            'filesystems.disks' => array_replace(config('filesystems.disks', []), $storage['disks']),
            'filesystems.public_uploads' => $storage['public_uploads'],
            'filesystems.payment_proofs_disk' => $storage['payment_proofs_disk'],
            'filesystems.admin_avatars_disk' => $storage['admin_avatars_disk'],
            'inertia.pages.paths' => array_values(array_unique([
                ...config('inertia.pages.paths', [resource_path('js/pages')]),
                resource_path('commerce/js/pages'),
            ])),
            'queue.connections.chatbot-reindex' => config('commerce.reindex_queue'),
            'fortify' => array_replace(config('fortify', []), config('commerce-fortify')),
        ]);
    }

    public function boot(): void
    {
        Product::observe(ProductEmbeddingObserver::class);
        ProductVariant::observe(ProductEmbeddingObserver::class);
        Category::observe(ProductEmbeddingObserver::class);

        if ($this->app->routesAreCached()) {
            return;
        }

        Route::middleware(['api', EncryptCookies::class, ExcludeFromSearch::class])
            ->prefix('api')
            ->group(base_path('routes/commerce/api.php'));

        Route::get('/commerce-assets/{directory}/{file}', PublicUploadController::class)
            ->whereIn('directory', ['catalogue', 'brands', 'categories', 'collections', 'homepage', 'mega-menu'])
            ->where('file', '(?:(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g|gif)|'.FileDestinations::SKU_QR_ASSET_PATTERN.')');
    }

    public static function webRoutes(): void
    {
        Route::middleware(CommerceInertia::class)
            ->withoutMiddleware(HandleInertiaRequests::class)
            ->group(base_path('routes/commerce/web.php'));
    }
}
