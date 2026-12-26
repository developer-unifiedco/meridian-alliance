<?php

namespace App\Notifications;

final class OrderAttention extends AdminAlert
{
    public function __construct(private string $orderNumber, private string $title, private bool $isReturn = false) {}

    public function databaseType(): string
    {
        return $this->isReturn ? 'return_requested' : 'order_cancelled_by_customer';
    }

    public function toDatabase(): array
    {
        return [
            'title' => $this->title,
            'body' => 'Order '.$this->orderNumber,
            'url' => route($this->isReturn ? 'admin.orders.returns' : 'admin.orders.index', ['search' => $this->orderNumber], absolute: false),
        ];
    }
}
