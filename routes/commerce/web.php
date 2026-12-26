<?php

use App\Homepage\Catalogue;
use App\Http\Controllers\AccountBagController;
use App\Http\Controllers\Admin\DemoSetupController;
use App\Http\Controllers\BagQuoteController;
use App\Http\Controllers\CatalogueDirectoryController;
use App\Http\Controllers\ChatbotMessageController;
use App\Http\Controllers\CheckoutController;
use App\Http\Controllers\CustomerAccountController;
use App\Http\Controllers\CustomerNotificationController;
use App\Http\Controllers\CustomerOrderController;
use App\Http\Controllers\CustomerPushSubscriptionController;
use App\Http\Controllers\CustomerSignInLinkController;
use App\Http\Controllers\DiscoveryController;
use App\Http\Controllers\GoogleSignInController;
use App\Http\Controllers\MeridianHomepageController;
use App\Http\Controllers\MeridianProductController;
use App\Http\Controllers\ProductReviewController;
use App\Http\Controllers\ShoppingCountryController;
use App\Http\Controllers\SitemapController;
use App\Http\Controllers\StorefrontProductController;
use App\Http\Controllers\StorefrontSessionController;
use App\Http\Controllers\SupportController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\EncryptHistoryMiddleware;

Route::get('/developer/set-up', [DemoSetupController::class, 'show'])->name('developer.setup');
Route::post('/developer/set-up', [DemoSetupController::class, 'run'])
    ->middleware('throttle:10,1')->name('developer.setup.run');

Route::permanentRedirect('/commerce-homepage-preview', '/')->name('commerce.homepage.preview');
Route::get('/shop', function (Request $request) {
    $query = $request->getQueryString();

    return redirect('/products'.($query ? '?'.$query : ''), 301);
});
Route::get('/discover/products/{id}', [StorefrontProductController::class, 'show'])->whereNumber('id')->name('products.show');
Route::get('/discover/{source}/{id}', DiscoveryController::class)->whereIn('source', Catalogue::DIRECTORIES)->whereNumber('id')->name('discover');
Route::get('/{source}', CatalogueDirectoryController::class)->whereIn('source', Catalogue::DIRECTORIES)->name('catalogue.directory');
Route::get('/products', MeridianHomepageController::class)->name('products');
Route::get('/products/{sku}', MeridianProductController::class)
    ->where('sku', 'MA-[A-Z0-9]+(?:-[A-Z0-9]+)*')->name('meridian.product');
Route::get('/robots.txt', [SitemapController::class, 'robots'])->name('robots');
Route::get('/sitemap.xml', [SitemapController::class, 'index'])->name('sitemap');
Route::get('/sitemaps/{source}/{page}.xml', [SitemapController::class, 'show'])
    ->whereIn('source', ['pages', ...Catalogue::SOURCES])->whereNumber('page')->name('sitemap.show');
Route::redirect('/products.html', '/products', 301);
Route::post('/chatbot/message', ChatbotMessageController::class)->name('chatbot.message');
Route::get('/storefront/session', StorefrontSessionController::class)->middleware('throttle:60,1')->name('storefront.session');
Route::get('/storefront/account', [CustomerAccountController::class, 'entry'])->name('customer.account');
Route::put('/storefront/country', ShoppingCountryController::class)->middleware('throttle:30,1')->block()->name('storefront.country.update');

Route::middleware(['guest:web', 'throttle:20,1'])->group(function () {
    Route::get('/auth/google/redirect', [GoogleSignInController::class, 'redirect'])->block()->name('google.redirect');
    Route::get('/auth/google/callback', [GoogleSignInController::class, 'callback'])->block()->name('google.callback');
    Route::get('/auth/google/complete-delivery', [GoogleSignInController::class, 'delivery'])
        ->middleware(EncryptHistoryMiddleware::class)->name('google.delivery');
    Route::post('/auth/google/complete-delivery', [GoogleSignInController::class, 'saveDelivery'])
        ->block()->name('google.delivery.save');
});

Route::middleware('guest:web')->controller(CustomerSignInLinkController::class)->group(function () {
    Route::post('/auth/sign-in-link', 'store')->middleware('throttle:sign-in-links')->name('customer.sign-in-link.send');
    Route::get('/auth/sign-in-link/{token}', 'show')->where('token', '[A-Za-z0-9]{64}')
        ->middleware('throttle:30,1')->name('customer.sign-in-link.confirm');
    Route::post('/auth/sign-in-link/{token}', 'redeem')->where('token', '[A-Za-z0-9]{64}')
        ->middleware('throttle:20,1')->block()->name('customer.sign-in-link.redeem');
});

Route::post('/storefront/bag/quote', BagQuoteController::class)->middleware('throttle:90,1')->name('storefront.bag.quote');

Route::post('/checkout', [CheckoutController::class, 'start'])->middleware('throttle:30,1')->block()->name('checkout.start');
Route::get('/checkout', [CheckoutController::class, 'show'])
    ->middleware(EncryptHistoryMiddleware::class)->block()->name('checkout.show');
Route::middleware('auth:web')->group(function () {
    Route::get('/storefront/account-bag', [AccountBagController::class, 'show'])->name('storefront.account-bag.show');
    Route::post('/storefront/account-bag', [AccountBagController::class, 'update'])
        ->middleware('throttle:120,1')->name('storefront.account-bag.update');
    Route::controller(CustomerPushSubscriptionController::class)->middleware('throttle:30,1')->group(function () {
        Route::post('/customer-push-subscriptions', 'store')->name('customer.push-subscriptions.store');
        Route::post('/customer-push-subscriptions/status', 'status')->name('customer.push-subscriptions.status');
        Route::delete('/customer-push-subscriptions', 'destroy')->name('customer.push-subscriptions.destroy');
    });
    Route::post('/discover/products/{id}/review', ProductReviewController::class)->whereNumber('id')
        ->middleware('throttle:12,1')->name('products.review');
    Route::middleware('throttle:30,1')->group(function () {
        Route::post('/checkout/address', [CheckoutController::class, 'saveAddress'])->block()->name('checkout.address.store');
        Route::put('/checkout/address/{id}', [CheckoutController::class, 'saveAddress'])->whereNumber('id')->block()->name('checkout.address.update');
        Route::post('/checkout/delivery', [CheckoutController::class, 'delivery'])->block()->name('checkout.delivery');
        Route::post('/checkout/restart', [CheckoutController::class, 'restart'])->block()->name('checkout.restart');
        Route::post('/checkout/discount', [CheckoutController::class, 'discount'])->block()->name('checkout.discount');
        Route::post('/checkout/place', [CheckoutController::class, 'place'])->block()->name('checkout.place');
        Route::get('/checkout/online/{orderNumber}', [CheckoutController::class, 'onlineReturn'])->block()->name('checkout.online.return');
        Route::post('/checkout/demo/start', [CheckoutController::class, 'startDemo'])->block()->name('checkout.demo.start');
        Route::post('/checkout/demo/verify', [CheckoutController::class, 'verifyDemo'])->block()->name('checkout.demo.verify');
        Route::post('/checkout/demo/complete', [CheckoutController::class, 'completeDemo'])->block()->name('checkout.demo.complete');
    });
    Route::post('/checkout/release', [CheckoutController::class, 'release'])->middleware('throttle:60,1')->name('checkout.release');
    Route::post('/checkout/order', [CheckoutController::class, 'store'])->middleware('throttle:15,1')->block()->name('checkout.store');
    Route::middleware(EncryptHistoryMiddleware::class)->group(function () {
        Route::prefix('my-support')->name('customer.support.')->controller(SupportController::class)->group(function () {
            Route::get('/', 'index')->name('index');
            Route::get('/new', 'create')->name('create');
            Route::post('/', 'store')->middleware('throttle:10,1')->name('store');
            Route::get('/{ticket}', 'show')->whereNumber('ticket')->name('show');
            Route::get('/{ticket}/messages', 'messages')->whereNumber('ticket')->name('messages.index');
            Route::post('/{ticket}/messages', 'reply')->whereNumber('ticket')->middleware('throttle:60,1')->name('messages.store');
        });
        Route::get('/my-profile', [CustomerAccountController::class, 'profile'])->name('customer.profile.show');
        Route::put('/my-profile', [CustomerAccountController::class, 'updateProfile'])->name('customer.profile.update');
        Route::get('/my-profile/complete-delivery', [CustomerAccountController::class, 'completeDelivery'])->name('customer.delivery.complete');
        Route::put('/my-profile/complete-delivery', [CustomerAccountController::class, 'saveDelivery'])->name('customer.delivery.save');
        Route::put('/my-profile/marketing', [CustomerAccountController::class, 'marketing'])->name('customer.profile.marketing');
        Route::get('/my-orders', [CustomerOrderController::class, 'index'])->name('customer.orders.index');
        Route::get('/my-orders/{orderNumber}', [CustomerOrderController::class, 'show'])->name('customer.orders.show');
        Route::get('/my-orders/{orderNumber}/invoice', [CustomerOrderController::class, 'invoice'])
            ->middleware('throttle:30,1')->name('customer.orders.invoice');
        Route::post('/my-orders/{orderNumber}/cancel', [CustomerOrderController::class, 'cancel'])
            ->middleware('throttle:10,1')->name('customer.orders.cancel');
        Route::post('/my-orders/{orderNumber}/returns', [CustomerOrderController::class, 'requestReturn'])
            ->middleware('throttle:10,1')->name('customer.orders.returns.store');
        Route::prefix('my-notifications')->name('customer.notifications.')->controller(CustomerNotificationController::class)->group(function () {
            Route::get('/', 'index')->name('index');
            Route::post('/read-all', 'readAll')->name('read-all');
            Route::post('/{update}/open', 'open')->whereUuid('update')->name('open');
        });
        Route::get('/my-order-updates', [CustomerNotificationController::class, 'index'])->name('customer.order-updates.index');
        Route::post('/my-order-updates/read-all', [CustomerNotificationController::class, 'readAll'])->name('customer.order-updates.read-all');
        Route::post('/my-order-updates/{update}/open', [CustomerNotificationController::class, 'open'])->whereUuid('update')->name('customer.order-updates.open');
        Route::get('/my-addresses', [CustomerAccountController::class, 'addresses'])->name('customer.addresses.index');
        Route::post('/my-addresses', [CustomerAccountController::class, 'addAddress'])
            ->middleware('throttle:30,1')->block()->name('customer.addresses.store');
        Route::put('/my-addresses/{address}', [CustomerAccountController::class, 'updateAddress'])
            ->whereNumber('address')->middleware('throttle:30,1')->block()->name('customer.addresses.update');
        Route::delete('/my-addresses/{address}', [CustomerAccountController::class, 'deleteAddress'])
            ->whereNumber('address')->middleware('throttle:30,1')->block()->name('customer.addresses.destroy');
    });
});

Route::getRoutes()->refreshNameLookups();

if (! Route::has('dashboard')) {
    Route::inertia('dashboard', 'dashboard')->middleware(['auth', 'verified'])->name('dashboard');
}

require __DIR__.'/settings.php';
require __DIR__.'/admin.php';
