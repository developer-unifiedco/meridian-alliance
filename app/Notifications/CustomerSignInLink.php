<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

final class CustomerSignInLink extends Notification
{
    public function __construct(public readonly string $url) {}

    public function via(): array
    {
        return ['mail'];
    }

    public function toMail(): MailMessage
    {
        return (new MailMessage)
            ->subject('Your Meridian Alliance sign-in link')
            ->line('Use this link to sign in to your Meridian Alliance account. It expires in 15 minutes and works once.')
            ->action('Sign in to Meridian Alliance', $this->url)
            ->line('If you did not request this link, you can ignore this email.');
    }
}
