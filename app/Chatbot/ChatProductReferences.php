<?php

namespace App\Chatbot;

use App\Homepage\Catalogue;

/**
 * @phpstan-import-type SearchResponse from SearchProducts
 * @phpstan-import-type ProductDetails from GetProductDetails
 *
 * @phpstan-type Reference array{marker: string, product_id: int, variant_id: int}
 * @phpstan-type Candidate array{product_id: int, max_price: ?float}
 * @phpstan-type ProductCard array{product_id: int, variant_id: int, name: string, variant_name: string, price: string, price_label: string, currency: string, in_stock: true, image: string, href: string, available_options?: list<string>}
 */
final class ChatProductReferences
{
    private const string MARKERS = '~\[\[\s*(?:product|variant)\b[^\[\]\r\n]*(?:\]\]|(?=\[|\]|\R|$))~iu';

    /** @var array<int, int> */
    private array $searchSelections = [];

    /** @var array<int, Candidate> */
    private array $searchVariants = [];

    /** @var array<int, list<int>> */
    private array $detailVariants = [];

    /** @var SearchResponse|null */
    private ?array $latestSearch = null;

    /** @param list<int> $previousProductIds */
    public function __construct(private readonly array $previousProductIds) {}

    public function allowsDetails(int $productId): bool
    {
        return isset($this->searchSelections[$productId]) || in_array($productId, $this->previousProductIds, true);
    }

    /** @param SearchResponse $result */
    public function addSearch(array $result): void
    {
        $this->latestSearch = $result;
        $cap = $result['applied_filters']['max_price'];

        foreach ($result['products'] as $product) {
            $id = $product['product_id'];
            $this->searchSelections[$id] ??= $product['matched_variant_id'];

            foreach ($product['variants'] as $variant) {
                if (! $variant['eligible'] || ! $variant['in_stock']) {
                    continue;
                }

                $variantId = $variant['variant_id'];
                $previous = $this->searchVariants[$variantId] ?? null;

                if ($previous === null || ($previous['max_price'] !== null && ($cap === null || $cap > $previous['max_price']))) {
                    $this->searchVariants[$variantId] = ['product_id' => $id, 'max_price' => $cap];
                }
            }
        }
    }

    /** @return SearchResponse|null */
    public function latestSearch(): ?array
    {
        return $this->latestSearch;
    }

    /** @param ProductDetails|null $product */
    public function addDetails(int $productId, ?array $product): void
    {
        $this->detailVariants[$productId] = [];

        foreach ($product['variants'] ?? [] as $variant) {
            if ($variant['in_stock']) {
                $this->detailVariants[$productId][] = $variant['variant_id'];
            }
        }
    }

    /** @return array{reply: string, references: list<Reference>, products: list<ProductCard>} */
    public function verify(string $reply): array
    {
        preg_match_all(self::MARKERS, $reply, $matches);

        if ($matches[0] === []) {
            return ['reply' => $reply, 'references' => [], 'products' => []];
        }

        $candidates = $this->candidates();
        $productIds = array_fill_keys(array_column($candidates, 'product_id'), true);
        $requested = [];

        foreach ($matches[0] as $marker) {
            if (preg_match('~\A\[\[(product|variant):([1-9][0-9]*)\]\]\z~', $marker, $parts) !== 1) {
                continue;
            }

            $id = filter_var($parts[2], FILTER_VALIDATE_INT);
            if ($id === false) {
                continue;
            }

            if ($parts[1] === 'product' && isset($productIds[$id])) {
                $requested[$marker] = ['product_id' => $id, 'variant_id' => null];
            } elseif ($parts[1] === 'variant' && isset($candidates[$id])) {
                $requested[$marker] = ['product_id' => $candidates[$id]['product_id'], 'variant_id' => $id];
            }
        }

        $live = $this->liveVariants($candidates, array_values(array_unique(array_column($requested, 'product_id'))));
        $references = [];
        $cards = [];
        $verified = preg_replace_callback(self::MARKERS, function (array $match) use ($requested, $live, &$references, &$cards): string {
            $marker = $match[0];
            $request = $requested[$marker] ?? null;
            if ($request === null) {
                return '';
            }

            $productId = $request['product_id'];
            $options = $live[$productId] ?? [];
            $preferred = $this->searchSelections[$productId] ?? null;
            $variantId = $request['variant_id'] ?? ($preferred !== null && isset($options[$preferred]) ? $preferred : array_key_first($options));

            if ($variantId === null || ! isset($options[$variantId])) {
                return '';
            }

            $references[$marker] = ['marker' => $marker, 'product_id' => $productId, 'variant_id' => $variantId];
            $card = $options[$variantId];
            $cards[$variantId] = [
                ...$card,
                'available_options' => array_values(array_unique(array_column($options, 'variant_name'))),
            ];

            return $request['variant_id'] === null ? $card['name'] : $card['name'].' ('.$card['variant_name'].')';
        }, $reply);

        return ['reply' => trim($verified ?? ''), 'references' => array_values($references), 'products' => array_values($cards)];
    }

    /** @return array<int, Candidate> */
    private function candidates(): array
    {
        $candidates = $this->searchVariants;

        foreach ($this->detailVariants as $productId => $variantIds) {
            if (isset($this->searchSelections[$productId])) {
                continue;
            }

            foreach ($variantIds as $variantId) {
                $candidates[$variantId] = ['product_id' => $productId, 'max_price' => null];
            }
        }

        return $candidates;
    }

    /**
     * @param  array<int, Candidate>  $candidates
     * @param  list<int>  $productIds
     * @return array<int, array<int, ProductCard>>
     */
    private function liveVariants(array $candidates, array $productIds): array
    {
        if ($productIds === []) {
            return [];
        }

        $rows = SearchProductVariants::available()->useWritePdo()
            ->whereIn('product_variants.product_id', $productIds)
            ->addSelect(['products.name as product_name', 'photo' => Catalogue::variantPhotoPath()])
            ->orderByDesc('product_variants.is_default')
            ->orderBy('product_variants.sort_order')
            ->orderBy('product_variants.id')
            ->get();

        $live = [];
        $currency = SearchProductVariants::currency();
        foreach ($rows as $row) {
            $candidate = $candidates[$row->id] ?? null;
            if ($candidate !== null && $candidate['product_id'] === (int) $row->product_id
                && ($candidate['max_price'] === null || (float) $row->price <= $candidate['max_price'])) {
                $productId = (int) $row->product_id;
                $variantId = (int) $row->id;
                $price = (string) $row->price;
                $live[$productId][$variantId] = [
                    'product_id' => $productId,
                    'variant_id' => $variantId,
                    'name' => (string) $row->getAttribute('product_name'),
                    'variant_name' => $row->name,
                    'price' => $price,
                    'price_label' => $price.' '.$currency,
                    'currency' => $currency,
                    'in_stock' => true,
                    'image' => get_file_asset($row->getAttribute('photo')),
                    'href' => route('products.show', ['id' => $productId, 'variant' => $variantId], false),
                ];
            }
        }

        return $live;
    }
}
