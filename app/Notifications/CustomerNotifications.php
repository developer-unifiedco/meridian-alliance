<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\DB;
use Throwable;

final class CustomerNotifications
{
    public const array TYPES = [CustomerOrderUpdate::TYPE, CustomerSupportUpdate::TYPE];

    public static function dispatch(User $customer, Notification $notification, CustomerPush $push): void
    {
        $customer->notifyNow($notification);

        if (CustomerPush::publicKey() === null) {
            return;
        }

        DB::afterCommit(function () use ($customer, $push): void {
            try {
                if ($customer->pushSubscriptions()->exists()) {
                    $customer->notify($push);
                }
            } catch (Throwable $exception) {
                report($exception);
            }
        });
    }
}
