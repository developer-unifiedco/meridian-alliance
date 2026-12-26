<?php

namespace App\Chatbot;

use SensitiveParameter;

/**
 * @phpstan-type Tool array{name: string, description: string, parameters: array<string, mixed>}
 * @phpstan-type ToolResult array{name: string, output: array<string, mixed>, id?: string}
 * @phpstan-type Message array{role: 'user'|'assistant', text: string}|array{role: 'assistant', reply: ChatReply}|array{role: 'tool', results: non-empty-list<ToolResult>}
 */
interface ChatClient
{
    /**
     * Generate one assistant reply. Replay a reply before supplying the results of its tool calls.
     *
     * @param  non-empty-list<Message>  $messages
     * @param  list<Tool>  $tools  Function definitions with JSON Schema parameters.
     *
     * @throws ProviderException
     */
    public function generate(
        #[SensitiveParameter] string $apiKey,
        string $model,
        string $systemPrompt,
        array $messages,
        array $tools = [],
        int $maxOutputTokens = 512,
        bool $allowToolCalls = true,
    ): ChatReply;
}
