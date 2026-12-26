<?php

namespace App\Console\Commands;

use App\Models\Admin;
use App\Notifications\AdminPushTest;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Config;
use Minishlink\WebPush\VAPID;
use Throwable;

class SendAdminPushTest extends Command
{
    protected $signature = 'admin:push:test {email : Email of the active admin who should receive the test}';

    protected $description = 'Queue a Web Push test for one admin’s enrolled devices';

    public function handle(): int
    {
        $subject = Config::get('webpush.vapid.subject');
        if (! is_string($subject) || ! $this->isContact($subject)) {
            $this->error('Set VAPID_SUBJECT to an HTTPS URL or a mailto: address.');

            return self::FAILURE;
        }

        try {
            VAPID::validate([
                'subject' => $subject,
                'publicKey' => Config::string('webpush.vapid.public_key'),
                'privateKey' => Config::string('webpush.vapid.private_key'),
            ]);
        } catch (Throwable) {
            $this->error('Configure a valid VAPID key pair before sending a test.');

            return self::FAILURE;
        }

        $admin = Admin::query()->where('email', $this->argument('email'))->where('is_active', true)->first();
        $devices = $admin?->routeNotificationForWebPush()->count() ?? 0;
        if ($admin === null || $devices === 0) {
            $this->error('No eligible browser subscriptions for the specified admin.');

            return self::FAILURE;
        }

        $admin->notify(new AdminPushTest);
        $this->info("Test dispatched for {$devices} enrolled browser(s).");

        return self::SUCCESS;
    }

    private function isContact(string $subject): bool
    {
        return (str_starts_with($subject, 'mailto:') && filter_var(substr($subject, 7), FILTER_VALIDATE_EMAIL) !== false)
            || (str_starts_with($subject, 'https://') && filter_var($subject, FILTER_VALIDATE_URL) !== false);
    }
}
