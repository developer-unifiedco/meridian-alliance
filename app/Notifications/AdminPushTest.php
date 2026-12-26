<?php

namespace App\Notifications;

use NotificationChannels\WebPush\WebPushMessage;

final class AdminPushTest extends AdminPushNotification
{
    public function toWebPush(): WebPushMessage
    {
        return (new WebPushMessage)
            ->title('Meridian Alliance Admin test')
            ->body('Browser notifications are working on this device.')
            ->icon('/meridian-assets/assets/icons/meridian-192.png')
            ->data(['url' => route('admin.dashboard', absolute: false)]);
    }
}
