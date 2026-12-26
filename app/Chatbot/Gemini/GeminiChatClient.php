<?php

namespace App\Chatbot\Gemini;

use App\Chatbot\ChatClient;
use App\Chatbot\ChatReply;
use App\Chatbot\ProviderException;
use App\Chatbot\ProviderFailure;
use SensitiveParameter;
use stdClass;

/**
 * @phpstan-import-type Message from ChatClient
 * @phpstan-import-type Tool from ChatClient
 * @phpstan-import-type ToolResult from ChatClient
 */
final readonly class GeminiChatClient implements ChatClient
{
    public function __construct(private GeminiTransport $transport) {}

    public function generate(
        #[SensitiveParameter] string $apiKey,
        string $model,
        string $systemPrompt,
        array $messages,
        array $tools = [],
        int $maxOutputTokens = 512,
        bool $allowToolCalls = true,
    ): ChatReply {
        if ($maxOutputTokens < 1) {
            throw new ProviderException(ProviderFailure::InvalidRequest);
        }

        $payload = [
            'systemInstruction' => ['parts' => [['text' => $systemPrompt]]],
            'contents' => array_map($this->content(...), $messages),
            'generationConfig' => ['maxOutputTokens' => $maxOutputTokens],
        ];

        if ($tools !== []) {
            $payload['tools'] = [['functionDeclarations' => array_map(
                static fn (array $tool): array => [
                    'name' => $tool['name'],
                    'description' => $tool['description'],
                    'parametersJsonSchema' => (object) $tool['parameters'],
                ],
                $tools,
            )]];

            if (! $allowToolCalls) {
                $payload['toolConfig'] = ['functionCallingConfig' => ['mode' => 'NONE']];
            }
        }

        return $this->reply($this->transport->post($apiKey, $model, 'generateContent', $payload));
    }

    /**
     * @param  Message  $message
     * @return object|array<string, mixed>
     */
    private function content(array $message): object|array
    {
        if (isset($message['reply'])) {
            $reply = $message['reply'];

            $continuation = $reply->continuation();

            if ($continuation !== null) {
                return $continuation;
            }

            if ($reply->toolCalls !== []) {
                throw new ProviderException(ProviderFailure::InvalidRequest);
            }

            $message = ['role' => 'assistant', 'text' => $reply->text];
        }

        if ($message['role'] === 'tool') {
            return ['role' => 'user', 'parts' => array_map($this->functionResponse(...), $message['results'])];
        }

        return [
            'role' => $message['role'] === 'assistant' ? 'model' : 'user',
            'parts' => [['text' => $message['text']]],
        ];
    }

    /**
     * @param  ToolResult  $result
     * @return array{functionResponse: array{name: string, response: object, id?: string}}
     */
    private function functionResponse(array $result): array
    {
        $response = ['name' => $result['name'], 'response' => (object) $result['output']];

        if (isset($result['id'])) {
            $response['id'] = $result['id'];
        }

        return ['functionResponse' => $response];
    }

    private function reply(stdClass $response): ChatReply
    {
        $candidates = $response->candidates ?? null;
        $candidate = is_array($candidates) ? ($candidates[0] ?? null) : null;
        $finishReason = $candidate->finishReason ?? null;
        $blockReason = $response->promptFeedback->blockReason ?? null;

        if (
            (is_string($blockReason) && ! in_array($blockReason, ['', 'BLOCK_REASON_UNSPECIFIED'], true))
            || in_array($finishReason, ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'], true)
        ) {
            throw new ProviderException(ProviderFailure::Blocked);
        }

        $truncated = $finishReason === 'MAX_TOKENS';
        $reportedTokenCount = $response->usageMetadata->totalTokenCount ?? null;
        $tokenCount = is_int($reportedTokenCount) ? $reportedTokenCount : null;
        $content = $candidate->content ?? null;

        if ($content === null && $truncated) {
            return new ChatReply('', [], $tokenCount, true);
        }

        $parts = $content->parts ?? null;

        if (! $content instanceof stdClass || ! is_array($parts) || ! array_is_list($parts)) {
            throw new ProviderException(ProviderFailure::InvalidResponse);
        }

        $text = '';
        $calls = [];

        foreach ($parts as $part) {
            if (! $part instanceof stdClass || ($part->thought ?? false) === true) {
                continue;
            }

            if (is_string($part->text ?? null)) {
                $text .= $part->text;
            }

            $call = $part->functionCall ?? null;

            if ($call === null) {
                continue;
            }

            $name = $call->name ?? null;
            $arguments = $call->args ?? new stdClass;
            $id = $call->id ?? null;

            if (! is_string($name) || $name === '' || ! $arguments instanceof stdClass || ($id !== null && ! is_string($id))) {
                throw new ProviderException(ProviderFailure::InvalidResponse);
            }

            $calls[] = $id === null
                ? ['name' => $name, 'arguments' => (array) $arguments]
                : ['name' => $name, 'arguments' => (array) $arguments, 'id' => $id];
        }

        if ($calls === [] && trim($text) === '' && ! $truncated) {
            throw new ProviderException(ProviderFailure::InvalidResponse);
        }

        // Preserve the ordered parts and their thought signatures for the next model call.
        $content->role ??= 'model';

        return new ChatReply($text, $calls, $tokenCount, $truncated, $content);
    }
}
