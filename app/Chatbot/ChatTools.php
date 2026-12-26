<?php

namespace App\Chatbot;

use App\Models\Category;

/**
 * @phpstan-import-type Tool from ChatClient
 * @phpstan-import-type ToolCall from ChatReply
 */
final readonly class ChatTools
{
    public function __construct(
        private SearchProducts $products,
        private GetProductDetails $details,
        private SearchStoreInfo $storeInfo,
    ) {}

    /** @return list<Tool> */
    public function declarations(): array
    {
        return [
            [
                'name' => 'search_products',
                'description' => 'Find available catalogue products for the customer’s shopping request.',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'query_en' => ['type' => 'string', 'description' => 'A concise English rewrite of the shopping need. Keep requested options.'],
                        'original_query' => ['type' => 'string', 'description' => 'The exact current customer message.'],
                        'max_price' => ['type' => 'number', 'minimum' => 0, 'description' => 'The customer’s maximum price in '.SearchProductVariants::currency().'.'],
                        'category' => ['type' => 'string', 'description' => 'The requested catalogue category name or slug, when supplied.'],
                    ],
                    'required' => ['query_en', 'original_query'],
                ],
            ],
            [
                'name' => 'get_product_details',
                'description' => 'Read live prices and stock. Use a product ID from this turn’s search results or verified recommendations in the recent conversation.',
                'parameters' => [
                    'type' => 'object',
                    'properties' => ['product_id' => ['type' => 'integer', 'minimum' => 1]],
                    'required' => ['product_id'],
                ],
            ],
            [
                'name' => 'search_store_info',
                'description' => 'Look up store policies and other store information. An empty result means there is no verified answer.',
                'parameters' => [
                    'type' => 'object',
                    'properties' => ['query' => ['type' => 'string', 'description' => 'A concise English rewrite of the store question, including relevant details from the conversation.']],
                    'required' => ['query'],
                ],
            ],
        ];
    }

    /**
     * @param  ToolCall  $call
     * @return array<string, mixed>
     */
    public function execute(array $call, string $customerMessage, ChatProductReferences $references, ChatKnowledgeSources $knowledge): array
    {
        $arguments = $call['arguments'];

        return match ($call['name']) {
            'search_products' => $this->searchProducts($arguments, $customerMessage, $references),
            'get_product_details' => $this->getProductDetails($arguments['product_id'] ?? null, $references),
            'search_store_info' => $this->searchStoreInfo($arguments['query'] ?? null, $customerMessage, $knowledge),
            default => ['error' => 'unknown_tool'],
        };
    }

    /**
     * @param  array<array-key, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function searchProducts(array $arguments, string $customerMessage, ChatProductReferences $references): array
    {
        $english = $this->text($arguments['query_en'] ?? null);
        $price = $arguments['max_price'] ?? null;
        $category = $arguments['category'] ?? null;

        if ($english === null || $this->text($arguments['original_query'] ?? null) === null
            || ($price !== null && ((! is_int($price) && ! is_float($price)) || ! is_finite($price) || $price < 0))
            || ($category !== null && $this->text($category, 140) === null)) {
            return ['error' => 'invalid_arguments'];
        }

        $price = $this->writtenBudget($price, $customerMessage);
        if (preg_match('/\b(?:from|in)\s+(?:the\s+)?([\pL][\pL &-]{0,100}?)(?:\s+section)?(?=[.,?!]|$)/iu', $customerMessage, $match) === 1) {
            $category = Category::query()->useWritePdo()->whereRaw('lower(name) = lower(?)', [trim($match[1])])->value('name') ?? $category;
        }
        $result = ($this->products)($english, $customerMessage, $price, is_string($category) ? $category : null);
        $references->addSearch($result);

        return $result;
    }

    private function writtenBudget(?float $budget, string $message): ?float
    {
        if (SearchProductVariants::currency() !== 'QAR') {
            return $budget;
        }

        $amounts = ['ഒരു' => 1.0, 'ഒന്ന്' => 1.0, 'ഒന്നര' => 1.5, 'രണ്ട്' => 2.0, 'മൂന്ന്' => 3.0, 'നാല്' => 4.0, 'അഞ്ച്' => 5.0, 'പത്ത്' => 10.0];
        $words = implode('|', array_keys($amounts));
        $units = '(?:റിയാൽ|ദിനാർ|ദിനാറ)';
        $limit = "/(?<!\p{L})(?:(?:ബജറ്റ്|പരമാവധി)\s+(?<named>{$words})\s+{$units}(?!\p{L})|(?<maximum>{$words})\s+{$units}(?=ിനുള്ളിൽ|ിനകം|ിൽ))/u";
        if (preg_match_all($limit, $message, $writtenLimits, PREG_SET_ORDER | PREG_UNMATCHED_AS_NULL) === 1) {
            $word = $writtenLimits[0]['named'] ?? $writtenLimits[0]['maximum'];

            return $word === null ? $budget : $amounts[$word];
        }

        if ($budget === null) {
            return null;
        }

        $currency = '(?:QAR|QR|riyals?|റിയാൽ)';
        $amount = '[0-9]+(?:[.,][0-9]+)*';
        $pattern = "~(?<![\pL\pN.,])(?:{$currency}\h*(?<after>{$amount})|(?<before>{$amount})\h*{$currency})(?![\pL\pN])~iu";

        if (preg_match_all($pattern, $message, $matches, PREG_SET_ORDER | PREG_UNMATCHED_AS_NULL) !== 1) {
            return $budget;
        }

        $written = $matches[0]['after'] ?? $matches[0]['before'];
        if (preg_match('/\A[0-9]+\.[0-9]{3}\z/', $written) === 1 && (float) str_replace('.', '', $written) === $budget) {
            return (float) $written;
        }

        return $budget;
    }

    /** @param list<int> $recentProductIds */
    public function followUpProduct(string $message, array $recentProductIds): ?int
    {
        if ($recentProductIds === [] || preg_match('/\b(?:compare|similar|alternatives?|another product)\b/iu', $message) === 1
            || preg_match('/\b(?:stock|left|available|cost|come in|shade|size|undo)\b|സ്റ്റോക്ക്|ലഭ്യമാ|വില/iu', $message) !== 1) {
            return null;
        }

        $matches = [];
        foreach ($recentProductIds as $id) {
            $product = ($this->details)($id);
            if ($product === null) {
                continue;
            }
            foreach ([$product['name'], ...array_column($product['variants'], 'name')] as $label) {
                if (mb_strlen($label) >= 4 && preg_match('/(?<![\pL\pN])'.preg_quote($label, '/').'(?![\pL\pN])/iu', $message) === 1) {
                    $matches[$id] = true;
                    break;
                }
            }
        }

        if ($matches !== []) {
            return count($matches) === 1 ? array_key_first($matches) : null;
        }

        return preg_match('/\b(?:does that come in|that (?:exact )?(?:size|product|one)|same (?:size|product|shade|one)|athe product|athil)\b/iu', $message) === 1
            ? $recentProductIds[0] : null;
    }

    /** @return array<string, mixed> */
    private function getProductDetails(mixed $id, ChatProductReferences $references): array
    {
        if (! is_int($id) || $id <= 0) {
            return ['error' => 'invalid_arguments'];
        }

        if (! $references->allowsDetails($id)) {
            return ['error' => 'unverified_product'];
        }

        $product = ($this->details)($id);
        $references->addDetails($id, $product);

        return ['product_id' => $id, 'product' => $product];
    }

    /** @return array<string, mixed> */
    private function searchStoreInfo(mixed $input, string $customerMessage, ChatKnowledgeSources $knowledge): array
    {
        $query = $this->text($input);

        if ($query === null) {
            return ['error' => 'invalid_arguments'];
        }

        $entries = ($this->storeInfo)($query, $customerMessage);
        $knowledge->rememberEntries($entries);

        return [
            'reference_only' => true,
            'entries' => array_map(static fn (array $entry): array => [
                'id' => $entry['id'], 'title' => $entry['title'], 'content' => $entry['content'],
            ], $entries),
        ];
    }

    private function text(mixed $input, int $maxLength = 500): ?string
    {
        if (! is_string($input) || str_contains($input, "\0")) {
            return null;
        }

        $text = trim($input);

        return $text !== '' && mb_strlen($text) <= $maxLength ? $text : null;
    }
}
