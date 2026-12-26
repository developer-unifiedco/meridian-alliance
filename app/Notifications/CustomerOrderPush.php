<?php

namespace App\Notifications;

use App\Support\OrderNumber;

final class CustomerOrderPush extends CustomerPush
{
    public function __construct(string $orderNumber, string $title)
    {
        parent::__construct(
            $title,
            'Open My Orders for details.',
            route('customer.orders.show', ['orderNumber' => OrderNumber::current($orderNumber)], false),
        );
    }
}
