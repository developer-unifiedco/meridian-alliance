<?php

namespace App\Jobs;

use App\Checkout\DemoCheckoutPayment;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

final class SettleDemoCheckout implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public int $reservationId) {}

    public function handle(DemoCheckoutPayment $payment): void
    {
        $payment->settle($this->reservationId);
    }
}
