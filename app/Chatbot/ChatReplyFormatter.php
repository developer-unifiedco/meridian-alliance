<?php

namespace App\Chatbot;

/** @phpstan-import-type ToolResult from ChatClient */
final readonly class ChatReplyFormatter
{
    private const string LINKS = '~(?:[a-z][a-z0-9+.-]*://|(?:https?|ftp|mailto|tel|javascript|data|file):|(?<!:)//|www\.|(?<![\pL\pN/])/(?=[a-z0-9_-]+/))[^\s<>\[\]()"“”]+|(?<![\pL\pN@._-])(?:[\pL\pN-]+\.)+(?:xn--[a-z0-9-]+|[\pL]{2,63})(?=$|[^\pL\pN_-])(?:[/?#][^\s<>\[\]()"“”]*)?~iu';

    public function __construct(private GetProductDetails $details) {}

    /** @param list<ToolResult> $results */
    public function cleanModelText(string $reply, array $results): string
    {
        $reply = html_entity_decode($reply, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $reply = preg_replace('~!?\[([^\]\r\n]+)\]\([^\r\n]*?\)~u', '$1', $reply) ?? '';
        $reply = strip_tags($reply);
        $reply = preg_replace(self::LINKS, '', $reply) ?? '';

        $budgets = [];
        foreach ($results as $result) {
            if ($result['name'] === 'search_products') {
                foreach (['requested_filters', 'applied_filters'] as $field) {
                    $filters = $result['output'][$field] ?? null;
                    $budget = is_array($filters) ? ($filters['max_price'] ?? null) : null;
                    if (is_float($budget) || is_int($budget)) {
                        $budgets[] = (float) $budget;
                    }
                }
            }
        }

        $number = '[0-9]+(?:[.,][0-9]+)*';
        $storeCurrency = match (SearchProductVariants::currency()) {
            'QAR' => 'QAR|QR|riyals?|റിയാൽ',
            'AED' => 'AED|dirhams?',
            default => preg_quote(SearchProductVariants::currency(), '~'),
        };
        $currency = $storeCurrency.'|QAR|QR|riyals?|AED|dirhams?|KWD|KD|dinars?|ദിനാർ|INR|USD|EUR|GBP|[₹$€£]';
        $prices = "~(?<![\pL\pN])(?:(?<prefix>{$currency})\h*(?<after>{$number})|(?<before>{$number})\h*(?<suffix>{$currency}))(?![\pL\pN])~iu";

        return preg_replace_callback($prices, static function (array $match) use ($budgets, $storeCurrency): string {
            $unit = $match['prefix'] !== '' ? $match['prefix'] : $match['suffix'];
            $amount = str_replace(',', '.', $match['prefix'] !== '' ? $match['after'] : $match['before']);

            return preg_match("~\A(?:{$storeCurrency})\z~iu", $unit) === 1
                && is_numeric($amount) && in_array((float) $amount, $budgets, true) ? $match[0] : '';
        }, $reply) ?? '';
    }

    /** @param list<ToolResult> $results */
    public function productFacts(array $results, string $message): ?string
    {
        $productIds = [];
        foreach ($results as $result) {
            if ($result['name'] === 'search_products' || $result['name'] === 'search_store_info') {
                return null;
            }

            $id = $result['output']['product_id'] ?? null;
            if ($result['name'] === 'get_product_details' && is_int($id)) {
                $productIds[$id] = true;
            }
        }

        if ($productIds === []) {
            return null;
        }

        $malayalam = preg_match('/\p{Malayalam}/u', $message) === 1;
        $groups = [];
        foreach (array_keys($productIds) as $id) {
            $product = ($this->details)($id);
            if ($product === null) {
                $groups[] = $malayalam ? 'ഈ ഉൽപ്പന്നം ഇപ്പോൾ ലഭ്യമല്ല.' : 'This product is no longer available.';

                continue;
            }

            $lines = [$product['name']];
            if (preg_match('/\b(?:come in (?:a )?(\d+(?:\.\d+)?\s*(?:mg|kg|g|ml|l))|athe product\s+([\p{L} -]+?)\s+shade)\b/iu', $message, $option, PREG_UNMATCHED_AS_NULL) === 1) {
                $requested = $option[1] ?? $option[2];
                $parts = preg_split('/\s+/u', $requested) ?: [];
                $pattern = '/(?<![\pL\pN])'.implode('\s*', array_map(fn (string $part): string => preg_quote($part, '/'), $parts)).'(?![\pL\pN])/iu';
                $found = array_any($product['variants'], fn (array $variant): bool => preg_match($pattern, $variant['name']) === 1);
                if (! $found) {
                    $lines[] = $malayalam ? "{$requested} ഓപ്ഷൻ ലഭ്യമല്ല." : "The {$requested} option isn’t listed.";
                }
            }
            foreach ($product['variants'] as $variant) {
                $status = $variant['in_stock']
                    ? ($malayalam ? 'സ്റ്റോക്കുണ്ട്' : 'In stock')
                    : ($malayalam ? 'സ്റ്റോക്കില്ല' : 'Out of stock');
                $lines[] = $variant['name'].' — '.$variant['price'].' '.$product['currency'].' — '.$status;
            }

            if ($product['variants'] === []) {
                $lines[] = $malayalam ? 'ഓപ്ഷനുകൾ നിലവിൽ ലഭ്യമല്ല.' : 'No options are currently listed.';
            }

            $groups[] = implode("\n", $lines);
        }

        return implode("\n\n", $groups);
    }
}
