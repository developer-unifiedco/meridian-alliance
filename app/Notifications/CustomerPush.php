<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

class CustomerPush extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(private string $title, private string $body, private string $url) {}

    public static function publicKey(): ?string
    {
        return config('webpush.vapid.private_key') ? (config('webpush.vapid.public_key') ?: null) : null;
    }

    public function via(): array
    {
        return [WebPushChannel::class];
    }

    public function viaQueues(): array
    {
        return [WebPushChannel::class => 'admin-push'];
    }

    public function toWebPush(): WebPushMessage
    {
        return (new WebPushMessage)
            ->title($this->title)
            ->body($this->body)
            ->icon('/meridian-assets/assets/icons/meridian-192.png')
            ->data(['url' => $this->url]);
    }
}
