<?php

namespace App\Listeners;

use Illuminate\Support\Facades\Log;
use NotificationChannels\WebPush\Events\NotificationFailed;

class LogFailedAdminPush
{
    public function handle(NotificationFailed $event): void
    {
        if (! $event->report->isSubscriptionExpired()) {
            Log::warning('Web Push delivery failed.', [
                'provider' => $event->report->getRequest()->getUri()->getHost(),
                'status' => $event->report->getResponse()?->getStatusCode(),
            ]);
        }
    }
}
