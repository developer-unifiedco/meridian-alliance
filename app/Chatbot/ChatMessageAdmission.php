<?php

namespace App\Chatbot;

use App\Models\ChatbotSettings;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

final class ChatMessageAdmission
{
    private const int PER_MINUTE = 10;

    public function reserve(string $sessionId, ?int $customerId, string $ipHash): void
    {
        DB::transaction(function () use ($sessionId, $customerId, $ipHash): void {
            // Serialize admission across web workers and release the lock before calling Gemini.
            $settings = ChatbotSettings::query()->lockForUpdate()->find(1);
            abort_unless($settings?->isUsable(), 503, 'The chatbot is unavailable right now.');

            $now = now();
            $timestamp = $now->getTimestamp();
            $tomorrow = $now->addDay()->startOfDay()->getTimestamp();
            $limits = [
                'daily' => [$settings->dailyMessageCap(), $tomorrow],
                'ip:'.$ipHash => [self::PER_MINUTE, $timestamp + 60],
                'session:'.$sessionId => [self::PER_MINUTE, $timestamp + 60],
            ];
            $active = DB::table('chatbot_message_limits')->whereIn('scope', array_keys($limits))
                ->where('expires_at', '>', $timestamp)->get()->keyBy('scope');

            $updates = [];
            foreach ($limits as $scope => [$cap, $expiry]) {
                $window = $active->get($scope);
                $used = (int) ($window->used ?? 0);
                $expiresAt = (int) ($window->expires_at ?? $expiry);

                if ($used >= $cap) {
                    $message = $scope === 'daily'
                        ? 'The chatbot has reached its daily message limit. Try again tomorrow.'
                        : 'You’re sending messages too quickly. Please try again shortly.';

                    throw new TooManyRequestsHttpException($expiresAt - $timestamp, $message);
                }

                $updates[] = ['scope' => $scope, 'used' => $used + 1, 'expires_at' => $expiresAt];
            }

            DB::table('chatbot_message_limits')->where('expires_at', '<=', $timestamp)->delete();
            DB::table('chatbot_message_limits')->upsert($updates, ['scope'], ['used', 'expires_at']);
            DB::table('chat_sessions')->insertOrIgnore([
                'uuid' => $sessionId,
                'user_id' => $customerId,
                'ip_hash' => $ipHash,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }, attempts: 3);
    }
}
