<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

abstract class QueuedOrderMail extends Notification implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 4;

    public function __construct()
    {
        $this->afterCommit();
    }

    public function via(): array
    {
        return ['mail'];
    }

    protected function withOrderDetails(MailMessage $message, string $title, string $number, ?OrderMailDetails $details, bool $admin = false): MailMessage
    {
        if ($details === null) {
            return $message;
        }

        return $message->view(['emails.order-update', 'emails.order-update-text'], [
            'title' => $title,
            'number' => $number,
            'details' => $details,
            'admin' => $admin,
            'introLines' => $admin ? [] : $message->introLines,
            'actionText' => $message->actionText,
            'actionUrl' => $message->actionUrl,
        ]);
    }

    /** @return list<int> */
    public function backoff(): array
    {
        // Spread retries when the SMTP server throttles a burst of order updates.
        return [random_int(12, 20), random_int(30, 55), random_int(90, 150)];
    }
}
