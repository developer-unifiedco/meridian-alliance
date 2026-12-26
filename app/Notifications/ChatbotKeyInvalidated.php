<?php

namespace App\Notifications;

final class ChatbotKeyInvalidated extends AdminAlert
{
    public function databaseType(): string
    {
        return 'chatbot_key_invalidated';
    }

    /** @return array{title: string, body: string, url: string} */
    public function toDatabase(): array
    {
        return [
            'title' => 'Gemini API key needs attention',
            'body' => 'Gemini repeatedly rejected the saved API key. Validate a working key in Chatbot settings before enabling the chatbot.',
            'url' => route('admin.chatbot.edit', absolute: false),
        ];
    }
}
