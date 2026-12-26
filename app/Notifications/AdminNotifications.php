<?php

namespace App\Notifications;

use App\Models\Admin;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Throwable;

final class AdminNotifications
{
    public static function dispatch(AdminAlert $notification): void
    {
        self::database($notification);

        if (blank(config('webpush.vapid.public_key')) || blank(config('webpush.vapid.private_key'))) {
            return;
        }

        DB::afterCommit(function () use ($notification): void {
            try {
                Admin::query()
                    ->where('is_active', true)
                    ->whereHas('pushSubscriptions')
                    ->chunkById(100, fn ($admins) => Notification::send($admins, $notification));
            } catch (Throwable $exception) {
                report($exception);
            }
        });
    }

    public static function database(AdminAlert $notification): void
    {
        Admin::query()->where('is_active', true)->chunkById(
            100,
            fn ($admins) => Notification::sendNow($admins, $notification, ['database']),
        );
    }

    public static function mailOrderUpdate(CustomerOrderUpdate $update): void
    {
        $notification = new AdminOrderStatusMail($update->orderNumber, $update->title, $update->details);

        try {
            Admin::query()->where('is_active', true)->chunkById(
                100,
                fn ($admins) => Notification::send($admins, $notification),
            );
        } catch (Throwable $exception) {
            report($exception);
        }
    }
}
