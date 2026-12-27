<?php

use App\Checkout\CheckoutReservations;
use App\Checkout\DemoCheckoutPayment;
use App\Checkout\HostedCheckoutPayment;
use App\Checkout\StripeCheckout;
use App\Checkout\StripeRefunds;
use App\Inventory\StockLevels;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

Schedule::command('chatbot:prune')->dailyAt('03:15')->timezone('UTC')->withoutOverlapping();

Artisan::command('checkout:maintain', function (CheckoutReservations $reservations, DemoCheckoutPayment $payment, HostedCheckoutPayment $hosted, StripeCheckout $stripe, StripeRefunds $refunds) {
    $expired = $reservations->expireUnpaid();
    $payment->settleDue();
    $refunds->maintain();
    $stripe->maintain();
    $hosted->maintain();

    $this->info("Expired {$expired} unpaid checkout holds.");
})->purpose('Expire unpaid holds and reconcile checkout payments');

Schedule::command('checkout:maintain')->everyMinute()->withoutOverlapping(5);

Artisan::command('inventory:refresh-expired', function (StockLevels $stock) {
    $stock->refreshExpiredStock();
})->purpose('Refresh warehouse stock alerts after batches expire');

Schedule::command('inventory:refresh-expired')->hourly()->withoutOverlapping();

Artisan::command('storefront:prune-activity', function (): void {
    $cutoff = now()->subDays(365);
    DB::table('storefront_activity')->where('recorded_at', '<', $cutoff)->delete();
    DB::table('storefront_cart_activity')->where('updated_at', '<', $cutoff)->delete();
})->purpose('Remove expired anonymous storefront activity');

Schedule::command('storefront:prune-activity')->dailyAt('03:40')->timezone('UTC')->withoutOverlapping();
