<?php

namespace App\Chatbot;

use App\Models\ChatbotSettings;
use App\Notifications\AdminNotifications;
use App\Notifications\ChatbotKeyInvalidated;
use Closure;
use Illuminate\Support\Facades\DB;

final class ChatbotKeyHealth
{
    private const int FAILURE_LIMIT = 3;

    private const int WINDOW_MINUTES = 10;

    /**
     * @template TResult
     *
     * @param  Closure(): TResult  $request
     * @return TResult
     */
    public static function using(ChatbotSettings $snapshot, Closure $request): mixed
    {
        try {
            return $request();
        } catch (ProviderException $exception) {
            if ($exception->failure === ProviderFailure::Authentication) {
                self::recordRejection($snapshot);
            }

            throw $exception;
        }
    }

    private static function recordRejection(ChatbotSettings $snapshot): void
    {
        DB::transaction(function () use ($snapshot): void {
            $settings = ChatbotSettings::query()->lockForUpdate()->findOrFail(1);

            // A late response from a replaced key or an already invalidated incident has no effect.
            if ($settings->key_validated_at === null
                || $settings->getRawOriginal('api_key') !== $snapshot->getRawOriginal('api_key')
                || $settings->getRawOriginal('key_validated_at') !== $snapshot->getRawOriginal('key_validated_at')) {
                return;
            }

            $now = now();
            if ($settings->key_auth_window_started_at === null
                || $settings->key_auth_window_started_at->lte($now->copy()->subMinutes(self::WINDOW_MINUTES))) {
                $settings->key_auth_window_started_at = $now;
                $settings->key_auth_failures = 0;
            }

            $settings->key_auth_failures++;
            if ($settings->key_auth_failures < self::FAILURE_LIMIT) {
                $settings->save();

                return;
            }

            $settings->key_validated_at = null;
            $settings->enabled = false;
            $settings->save();
            AdminNotifications::database(new ChatbotKeyInvalidated);
        }, attempts: 3);
    }
}
