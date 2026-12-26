<?php

use App\Http\Controllers\Admin\AuthController;
use App\Http\Controllers\Admin\BrandController;
use App\Http\Controllers\Admin\CategoryController;
use App\Http\Controllers\Admin\ChatbotKnowledgeController;
use App\Http\Controllers\Admin\ChatbotSettingsController;
use App\Http\Controllers\Admin\CheckoutSettingsController;
use App\Http\Controllers\Admin\CollectionController;
use App\Http\Controllers\Admin\CountryController;
use App\Http\Controllers\Admin\CustomerController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\DemoSetupController;
use App\Http\Controllers\Admin\DropdownOptionsController;
use App\Http\Controllers\Admin\InventoryController;
use App\Http\Controllers\Admin\MegaMenuController;
use App\Http\Controllers\Admin\PageManagementController;
use App\Http\Controllers\Admin\NotificationController;
use App\Http\Controllers\Admin\OrderController;
use App\Http\Controllers\Admin\OffersController;
use App\Http\Controllers\Admin\PasswordResetController;
use App\Http\Controllers\Admin\OrderReturnController;
use App\Http\Controllers\Admin\ProductController;
use App\Http\Controllers\Admin\ProductMarketController;
use App\Http\Controllers\Admin\ProfileController;
use App\Http\Controllers\Admin\PushSubscriptionController;
use App\Http\Controllers\Admin\SiteSettingsController;
use App\Http\Controllers\Admin\StorefrontReportController;
use App\Http\Controllers\Admin\StorefrontContentController;
use App\Http\Controllers\Admin\TaxSettingsController;
use App\Http\Controllers\Admin\TransactionController;
use App\Http\Controllers\Admin\WarehousePreferenceController;
use App\Http\Controllers\Admin\WholesaleProductController;
use App\Http\Controllers\Admin\WholesaleQuoteController;
use App\Http\Controllers\SupportController;
use App\Http\Middleware\AuthenticateAdminSession;
use App\Http\Middleware\AuthenticateCommerceAdmin;
use App\Http\Middleware\RedirectCommerceAdmin;
use Illuminate\Support\Facades\Route;

Route::prefix('admin')->name('admin.')->group(function () {
    Route::get('setup', [DemoSetupController::class, 'show'])->name('setup');
    Route::post('setup', [DemoSetupController::class, 'run'])->middleware('throttle:10,1')->name('setup.run');

    Route::middleware(RedirectCommerceAdmin::class.':admin')->group(function () {
        Route::get('login', [AuthController::class, 'create'])->name('login');
        Route::post('login', [AuthController::class, 'store'])->middleware('throttle:10,1')->name('login.store');
        Route::get('forgot-password', [PasswordResetController::class, 'requestLink'])->name('password.request');
        Route::post('forgot-password', [PasswordResetController::class, 'sendLink'])->middleware('throttle:5,1')->name('password.email');
        Route::get('reset-password/{token}', [PasswordResetController::class, 'edit'])->name('password.reset');
        Route::post('reset-password', [PasswordResetController::class, 'update'])->middleware('throttle:10,1')->name('password.update');
    });

    Route::middleware([AuthenticateCommerceAdmin::class.':admin', AuthenticateAdminSession::class])->group(function () {
        Route::get('/', DashboardController::class)->name('dashboard');
        Route::prefix('profile')->name('profile.')->controller(ProfileController::class)->group(function () {
            Route::get('/', 'edit')->name('edit');
            Route::patch('/', 'update')->middleware('throttle:10,1')->name('update');
            Route::put('/password', 'updatePassword')->middleware('throttle:10,1')->name('password');
            Route::get('/avatar', 'showAvatar')->name('avatar.show');
            Route::post('/avatar', 'updateAvatar')->middleware('throttle:10,1')->name('avatar.update');
            Route::delete('/avatar', 'deleteAvatar')->name('avatar.destroy');
        });
        Route::put('warehouse-preference', WarehousePreferenceController::class)->name('warehouse-preference.update');
        Route::prefix('support')->name('support.')->controller(SupportController::class)->group(function () {
            Route::get('/', 'index')->name('index');
            Route::get('/{ticket}', 'show')->whereNumber('ticket')->name('show');
            Route::get('/{ticket}/messages', 'messages')->whereNumber('ticket')->name('messages.index');
            Route::post('/{ticket}/messages', 'reply')->whereNumber('ticket')->middleware('throttle:60,1')->name('messages.store');
            Route::put('/{ticket}/accept', 'accept')->whereNumber('ticket')->name('accept');
            Route::put('/{ticket}/resolve', 'resolve')->whereNumber('ticket')->name('resolve');
        });
        Route::post('countries/price-copy/preview', [CountryController::class, 'previewPrices'])->name('countries.price-copy.preview');
        Route::resource('countries', CountryController::class)->only(['index', 'store', 'update']);
        Route::get('delivery-settings', [SiteSettingsController::class, 'edit'])->name('delivery-settings.edit');
        Route::put('delivery-settings/{country}', [SiteSettingsController::class, 'update'])->name('delivery-settings.update');
        Route::patch('delivery-settings/{country}/status', [SiteSettingsController::class, 'updateStatus'])->name('delivery-settings.status');
        Route::put('delivery-settings', [SiteSettingsController::class, 'updateLegacy']);
        Route::get('checkout-settings', [CheckoutSettingsController::class, 'edit'])->name('checkout-settings.edit');
        Route::get('offers', [OffersController::class, 'index'])->name('offers.index');
        Route::put('offers/{country}/discount', [OffersController::class, 'discount'])->name('offers.discount');
        Route::put('offers/{country}/product', [OffersController::class, 'product'])->name('offers.product');
        Route::put('checkout-settings/{country}', [CheckoutSettingsController::class, 'update'])->name('checkout-settings.update');
        Route::get('tax-settings', [TaxSettingsController::class, 'edit'])->name('tax-settings.edit');
        Route::put('tax-settings', [TaxSettingsController::class, 'update'])->name('tax-settings.update');
        Route::redirect('site-settings', '/admin/delivery-settings')->name('site-settings.edit');
        Route::put('site-settings', [SiteSettingsController::class, 'updateLegacy'])->name('site-settings.update');
        Route::post('logout', [AuthController::class, 'destroy'])->name('logout');
        Route::post('push-subscriptions', [PushSubscriptionController::class, 'store'])->name('push-subscriptions.store');
        Route::post('push-subscriptions/status', [PushSubscriptionController::class, 'status'])->name('push-subscriptions.status');
        Route::delete('push-subscriptions', [PushSubscriptionController::class, 'destroy'])->name('push-subscriptions.destroy');

        Route::get('notifications', [NotificationController::class, 'index'])->name('notifications.index');
        Route::get('notifications/counts', [NotificationController::class, 'counts'])->name('notifications.counts');
        Route::post('notifications/read-all', [NotificationController::class, 'readAll'])->name('notifications.read-all');
        Route::post('notifications/{notification}/open', [NotificationController::class, 'open'])->whereUuid('notification')->name('notifications.open');

        Route::get('chatbot', [ChatbotSettingsController::class, 'edit'])->name('chatbot.edit');
        Route::put('chatbot', [ChatbotSettingsController::class, 'update'])->name('chatbot.update');
        Route::put('chatbot/key', [ChatbotSettingsController::class, 'updateKey'])->name('chatbot.key.update');
        Route::put('chatbot/enabled', [ChatbotSettingsController::class, 'updateEnabled'])->name('chatbot.enabled.update');
        Route::post('chatbot/reindex', [ChatbotSettingsController::class, 'reindex'])->name('chatbot.reindex');
        Route::post('chatbot/knowledge', [ChatbotKnowledgeController::class, 'store'])->name('chatbot.knowledge.store');
        Route::put('chatbot/knowledge/{entry}', [ChatbotKnowledgeController::class, 'update'])->whereNumber('entry')->name('chatbot.knowledge.update');
        Route::delete('chatbot/knowledge/{entry}', [ChatbotKnowledgeController::class, 'destroy'])->whereNumber('entry')->name('chatbot.knowledge.destroy');

        Route::get('mega-menu', [MegaMenuController::class, 'edit'])->name('mega-menu.edit');
        Route::post('mega-menu', [MegaMenuController::class, 'update'])->name('mega-menu.update');
        Route::redirect('page-management', '/admin/page-management/home');
        Route::get('page-management/{page}', [PageManagementController::class, 'edit'])
            ->whereIn('page', ['home', 'navigation', 'shop'])->name('page-management.edit');
        Route::put('page-management/{page}', [PageManagementController::class, 'update'])
            ->whereIn('page', ['home', 'navigation', 'shop'])->name('page-management.update');
        Route::get('page-preview/{page}', [PageManagementController::class, 'preview'])
            ->whereIn('page', ['home', 'navigation', 'shop'])->name('page-management.preview');
        Route::get('page-preview-data', \App\Http\Controllers\StorefrontContentController::class)
            ->name('page-preview-data');
        Route::get('homepage/options/{source}', \App\Http\Controllers\StorefrontCatalogueOptionsController::class)
            ->whereIn('source', ['products', 'collections', 'categories', 'brands'])->name('page-destinations');
        Route::get('storefront-content', [StorefrontContentController::class, 'edit'])->name('storefront-content.edit');
        Route::put('storefront-content', [StorefrontContentController::class, 'update'])->name('storefront-content.update');

        Route::get('options/{type}', DropdownOptionsController::class)
            ->whereIn('type', ['brands', 'categories', 'parent-categories', 'products', 'wholesale-products', 'variants', 'offer-variants', 'batches'])
            ->name('options');

        Route::resource('brands', BrandController::class)->only(['index', 'show', 'store', 'update', 'destroy']);
        Route::resource('categories', CategoryController::class)->only(['index', 'store', 'update', 'destroy']);
        Route::resource('products', ProductController::class)->only(['index', 'store', 'update', 'destroy']);
        Route::get('products/{product}', [ProductController::class, 'show'])->name('products.show');
        Route::get('products/{product}/markets', [ProductMarketController::class, 'edit'])->name('products.markets.edit');
        Route::put('products/{product}/markets/{country}', [ProductMarketController::class, 'update'])->name('products.markets.update');
        Route::get('products/{product}/variants/{variant}/batches', [ProductController::class, 'batches'])
            ->scopeBindings()
            ->name('products.variants.batches');
        Route::post('products/{product}/variants', [ProductController::class, 'storeVariant'])->name('products.variants.store');
        Route::put('products/{product}/variants', [ProductController::class, 'syncVariants'])->name('products.variants.sync');
        Route::post('products/{product}/stock', [ProductController::class, 'addStock'])->name('products.stock.add');
        Route::resource('collections', CollectionController::class)->only(['index', 'store', 'update', 'destroy']);

        Route::get('inventory', [InventoryController::class, 'index'])->name('inventory.index');
        Route::put('inventory/stocks/{stock}', [InventoryController::class, 'updateStock'])->name('inventory.stocks.update');
        Route::post('inventory/batches', [InventoryController::class, 'storeBatch'])->name('inventory.batches.store');
        Route::put('inventory/batches/{batch}', [InventoryController::class, 'updateBatch'])->name('inventory.batches.update');
        Route::delete('inventory/batches/{batch}', [InventoryController::class, 'destroyBatch'])->name('inventory.batches.destroy');

        Route::get('orders', [OrderController::class, 'index'])->name('orders.index');
        Route::get('orders/awaiting-approval', [OrderController::class, 'index'])
            ->defaults('queue', 'approval')->name('orders.approval');
        Route::get('orders/pending-shipment', [OrderController::class, 'index'])
            ->defaults('queue', 'shipment')->name('orders.shipment');
        Route::get('orders/in-transit', [OrderController::class, 'index'])
            ->defaults('queue', 'in-transit')->name('orders.in-transit');
        Route::get('orders/returns', [OrderController::class, 'index'])
            ->defaults('queue', 'returns')->name('orders.returns');
        Route::put('orders/{order}/returns/{orderReturn}', OrderReturnController::class)
            ->whereNumber('orderReturn')->name('orders.returns.update');
        Route::get('orders/{order}/payment-proof', [OrderController::class, 'downloadPaymentProof'])->name('orders.payment-proof');
        Route::put('orders/{order}', [OrderController::class, 'update'])->name('orders.update');
        Route::get('transactions', [TransactionController::class, 'index'])->name('transactions.index');
        Route::resource('wholesale-products', WholesaleProductController::class)->only(['index', 'store', 'update', 'destroy']);
        Route::get('wholesale-quotes', [WholesaleQuoteController::class, 'index'])->name('wholesale-quotes.index');
        Route::post('wholesale-quotes/{quote:reference}/send', [WholesaleQuoteController::class, 'send'])
            ->middleware('throttle:20,1')->name('wholesale-quotes.send');

        Route::get('customers', [CustomerController::class, 'index'])->name('customers.index');
        Route::get('reports', [StorefrontReportController::class, 'index'])->name('reports.index');
        Route::get('reports/export', [StorefrontReportController::class, 'export'])
            ->middleware('throttle:12,1')->name('reports.export');
        Route::get('customers/{customer}', [CustomerController::class, 'show'])
            ->whereNumber('customer')->name('customers.show');
    });
});
