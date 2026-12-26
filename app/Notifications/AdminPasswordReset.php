<?php

namespace App\Notifications;

use App\Models\Admin;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

final class AdminPasswordReset extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(#[\SensitiveParameter] public readonly string $token)
    {
        $this->onConnection('deferred');
    }

    public function via(Admin $admin): array
    {
        return ['mail'];
    }

    public function shouldSend(Admin $admin): bool
    {
        return $admin->is_active;
    }

    public function toMail(Admin $admin): MailMessage
    {
        $path = route('admin.password.reset', ['token' => $this->token, 'email' => $admin->email], absolute: false);

        return (new MailMessage)
            ->subject('Reset your Meridian Alliance admin password')
            ->line('A password reset was requested for your staff account.')
            ->action('Reset admin password', rtrim(config('app.url'), '/').$path)
            ->line('This link expires in '.config('auth.passwords.admins.expire').' minutes.')
            ->line('If you did not request a reset, you can ignore this email.');
    }
}
