<?php

namespace App\Chatbot;

/**
 * @phpstan-type ToolCall array{name: string, arguments: array<array-key, mixed>, id?: string}
 */
final readonly class ChatReply
{
    /**
     * @param  list<ToolCall>  $toolCalls
     */
    public function __construct(
        public string $text,
        public array $toolCalls,
        public ?int $tokenCount,
        public bool $truncated,
        private ?object $continuation = null,
    ) {}

    /**
     * Provider-owned turn data for replay within the current tool loop.
     */
    public function continuation(): ?object
    {
        return $this->continuation;
    }
}
