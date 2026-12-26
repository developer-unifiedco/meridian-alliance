<?php

namespace App\Notifications;

use App\Support\OrderNumber;

final class NewOrderPlaced extends AdminAlert
{
    public function __construct(
        public readonly string $orderNumber,
        public readonly string $totalAmount,
        public readonly string $currency = 'QAR',
    ) {}

    public function databaseType(): string
    {
        return 'order_placed';
    }

    /** @return array{title: string, body: string, url: string} */
    public function toDatabase(): array
    {
        $number = OrderNumber::current($this->orderNumber);

        return [
            'title' => 'New order '.$number,
            'body' => 'Total: '.$this->currency.' '.$this->totalAmount,
            'url' => route('admin.orders.index', ['search' => $number], absolute: false),
        ];
    }
}
