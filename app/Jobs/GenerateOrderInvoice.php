<?php

namespace App\Jobs;

use App\Models\Order;
use App\Orders\OrderInvoice;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

final class GenerateOrderInvoice implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 60;

    public int $uniqueFor = 900;

    public function __construct(public int $orderId) {}

    public function uniqueId(): string
    {
        return (string) $this->orderId;
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [10, 60];
    }

    public function handle(OrderInvoice $invoice): void
    {
        $invoice->prepare($this->orderId);
    }

    public function failed(?Throwable $exception): void
    {
        Order::query()->whereKey($this->orderId)->whereNull('invoice_generated_at')
            ->update(['invoice_failed_at' => now()]);
    }
}
