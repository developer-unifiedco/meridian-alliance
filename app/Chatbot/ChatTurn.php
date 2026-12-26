<?php

namespace App\Chatbot;

/**
 * @phpstan-import-type ToolResult from ChatClient
 * @phpstan-import-type Reference from ChatProductReferences
 * @phpstan-import-type ProductCard from ChatProductReferences
 * @phpstan-import-type Source from ChatKnowledgeSources
 */
final readonly class ChatTurn
{
    /**
     * @param  list<ToolResult>  $toolResults
     * @param  list<Reference>  $productReferences
     * @param  list<ProductCard>  $products
     * @param  list<Source>  $knowledgeSources
     */
    public function __construct(
        public string $reply,
        public array $toolResults,
        public ?int $tokenCount,
        public array $productReferences = [],
        public array $products = [],
        public array $knowledgeSources = [],
    ) {}
}
