<?php

use App\Homepage\Catalogue;
use App\Http\Controllers\MyFatoorahWebhookController;
use App\Http\Controllers\StorefrontCatalogueController;
use App\Http\Controllers\StorefrontCatalogueOptionsController;
use App\Http\Controllers\StorefrontProductController;
use App\Http\Controllers\StorefrontShopController;
use App\Http\Controllers\StripeWebhookController;
use Illuminate\Support\Facades\Route;

Route::get('/storefront/catalogue', StorefrontCatalogueController::class)->name('storefront.catalogue');
Route::match(['get', 'post'], '/storefront/shop', StorefrontShopController::class)->name('storefront.shop');
Route::get('/storefront/catalogue/options/{source}', StorefrontCatalogueOptionsController::class)
    ->whereIn('source', Catalogue::SOURCES)->name('storefront.catalogue.options');
Route::get('/storefront/products/{id}/variants', [StorefrontProductController::class, 'variants'])
    ->whereNumber('id')->name('storefront.products.variants');
Route::post('/webhook/payments/stripe', StripeWebhookController::class)->name('storefront.payments.stripe');
Route::post('/storefront/payments/myfatoorah/{country}', MyFatoorahWebhookController::class)
    ->whereIn('country', ['QA', 'AE'])->middleware('throttle:120,1')->name('storefront.payments.myfatoorah');
