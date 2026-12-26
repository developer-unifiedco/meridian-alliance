<?php

namespace App\Actions;

use App\Constants\OrderStatus;
use App\Models\Admin;
use App\Models\Order;
use App\Models\SupportTicket;

final class AdminNavigationCounts
{
    /** @return array{unread: int, orders: int, pendingShipment: int, inTransit: int, supportPending: int} */
    public static function forAdmin(Admin $admin): array
    {
        return [
            'unread' => $admin->unreadNotifications()->count(),
            'orders' => Order::query()->count(),
            'pendingShipment' => Order::query()->whereIn('status', OrderStatus::PENDING_SHIPMENT_STATUSES)->count(),
            'inTransit' => Order::query()->where('status', OrderStatus::SHIPPED)->count(),
            'supportPending' => SupportTicket::query()->where('status', SupportTicket::PENDING)->count(),
        ];
    }
}
