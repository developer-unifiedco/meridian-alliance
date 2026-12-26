<?php

namespace App\Notifications;

use NotificationChannels\WebPush\WebPushMessage;

abstract class AdminAlert extends AdminPushNotification
{
    abstract public function databaseType(): string;

    /** @return array{title: string, body: string, url: string} */
    abstract public function toDatabase(): array;

    public function toWebPush(): WebPushMessage
    {
        $alert = $this->toDatabase();

        return (new WebPushMessage)
            ->title($alert['title'])
            ->body($alert['body'])
            ->icon('/meridian-assets/assets/icons/meridian-192.png')
            ->data(['url' => $alert['url']]);
    }
}
