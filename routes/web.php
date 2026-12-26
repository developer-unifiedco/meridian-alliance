<?php

use App\Http\Controllers\MeridianHomepageController;
use App\Http\Controllers\MarketingUnsubscribeController;
use App\Http\Controllers\StorefrontActivityController;
use App\Http\Controllers\StorefrontContentController;
use App\Http\Controllers\WholesaleQuoteController;
use App\Providers\CommerceServiceProvider;
use Illuminate\Support\Facades\Route;

Route::get('/', MeridianHomepageController::class)->name('home');
Route::match(['get', 'post'], '/email/unsubscribe/{customer}', MarketingUnsubscribeController::class)
    ->middleware(['signed', 'throttle:12,1'])->name('marketing.unsubscribe');
Route::post('/storefront/activity', StorefrontActivityController::class)->middleware('throttle:120,1')->name('storefront.activity');
Route::get('/wholesale', MeridianHomepageController::class)->name('wholesale');
Route::get('/wholesale/catalogue', [WholesaleQuoteController::class, 'catalogue'])->name('wholesale.catalogue');
Route::post('/wholesale/quote', WholesaleQuoteController::class)->middleware('throttle:6,1')->name('wholesale.quote');
Route::get('/storefront/content', StorefrontContentController::class)->name('storefront.content');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';

// Commerce installer routes.
CommerceServiceProvider::webRoutes();
