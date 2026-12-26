<?php

namespace App\Notifications;

use App\Models\Admin;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushChannel;

abstract class AdminPushNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /** @return list<class-string<WebPushChannel>> */
    public function via(Admin $notifiable): array
    {
        return [WebPushChannel::class];
    }

    /** @return array<class-string<WebPushChannel>, string> */
    public function viaQueues(): array
    {
        return [WebPushChannel::class => 'admin-push'];
    }
}
