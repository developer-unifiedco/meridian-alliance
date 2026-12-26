<?php

namespace App\Chatbot;

use App\Models\ChatbotSettings;
use App\Models\Product;
use DomainException;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;

/**
 * @phpstan-type Variant array{variant_id: int, name: string, price: string, in_stock: bool, eligible: bool, matched_options: list<string>}
 * @phpstan-type SearchResult array{product_id: int, score: float, matched_variant_id: int, price_range: array{min: string, max: string}, variants: non-empty-list<Variant>}
 * @phpstan-type Filters array{max_price: ?float, category: ?string}
 * @phpstan-type Relaxation 'budget_increased'|'category_removed'|'budget_removed'
 * @phpstan-type SearchResponse array{products: list<SearchResult>, match_quality: 'exact'|'closest'|null, top_score: ?float, requested_filters: Filters, applied_filters: Filters, relaxed_filters: list<Relaxation>}
 */
final readonly class SearchProducts
{
    public function __construct(private EmbeddingClient $embeddings) {}

    /**
     * @return SearchResponse
     */
    public function __invoke(string $queryEn, string $originalQuery, ?float $maxPrice = null, ?string $category = null): array
    {
        $queryEn = trim($queryEn);
        $originalQuery = trim($originalQuery);
        $category = trim($category ?? '');
        $category = $category === '' ? null : $category;

        if ($queryEn === '') {
            throw new InvalidArgumentException('Product search requires an English query.');
        }

        if ($maxPrice !== null && (! is_finite($maxPrice) || $maxPrice < 0)) {
            throw new InvalidArgumentException('The product search budget must be a non-negative amount in QAR.');
        }

        if (DB::connection()->getDriverName() !== 'pgsql') {
            throw new DomainException('Chatbot product search requires PostgreSQL.');
        }

        $originalQuery = $originalQuery === '' ? $queryEn : $originalQuery;

        if (! SearchProductVariants::hasAvailableProducts()) {
            return $this->finish($originalQuery, $this->noResults(['max_price' => $maxPrice, 'category' => $category]));
        }

        $settings = ChatbotSettings::query()->useWritePdo()->findOrFail(1);

        for ($attempt = 0; $attempt < 2; $attempt++) {
            $key = $settings->api_key;
            $model = $settings->embeddingModel();

            if ($key === null || ! $settings->hasValidatedKey()) {
                throw new DomainException('Product search requires a validated Gemini API key.');
            }

            $vector = ChatbotKeyHealth::using($settings, fn () => $this->embeddings->embed($key, $model, $queryEn, EmbeddingPurpose::Query));

            if (count($vector) !== EmbeddingClient::DIMENSIONS) {
                throw new ProviderException(ProviderFailure::InvalidResponse);
            }

            $result = DB::transaction(function () use ($model, $vector, $queryEn, $originalQuery, $maxPrice, $category): array|ChatbotSettings {
                // Match the model and vectors under the same settings lock used by re-index publication.
                $current = ChatbotSettings::query()->sharedLock()->findOrFail(1);

                if ($current->embeddingModel() !== $model || ! $current->hasValidatedKey()) {
                    return $current;
                }

                return $this->search($vector, $queryEn, $originalQuery, $maxPrice, $category);
            });

            if (is_array($result)) {
                return $this->finish($originalQuery, $result);
            }

            $settings = $result;
        }

        throw new DomainException('The Gemini embedding settings changed during product search. Try again.');
    }

    /**
     * @param  SearchResponse  $result
     * @return SearchResponse
     */
    private function finish(string $query, array $result): array
    {
        if ($result['match_quality'] !== 'exact') {
            try {
                DB::transaction(fn () => DB::table('chatbot_unmatched_queries')->insert([
                    'query' => mb_substr($query, 0, 500),
                    'top_score' => $result['top_score'],
                    'created_at' => now(),
                ]));
            } catch (QueryException $exception) {
                Log::warning('Could not record unmatched chatbot search.', ['sql_state' => $exception->getCode()]);
            }
        }

        return $result;
    }

    /**
     * @param  list<float>  $vector
     * @return SearchResponse
     */
    private function search(array $vector, string $queryEn, string $originalQuery, ?float $maxPrice, ?string $category): array
    {
        /** @var list<array{?float, ?string, list<Relaxation>}> $attempts */
        $attempts = [[$maxPrice, $category, []]];
        $raisedBudget = $maxPrice === null ? null : min($maxPrice * 1.25, 9_999_999.999);
        $canRaiseBudget = $raisedBudget !== null && $raisedBudget > $maxPrice;

        if ($canRaiseBudget) {
            $attempts[] = [$raisedBudget, $category, ['budget_increased']];
        }

        if ($category !== null) {
            $attempts[] = [$maxPrice, null, ['category_removed']];

            if ($canRaiseBudget) {
                $attempts[] = [$raisedBudget, null, ['category_removed', 'budget_increased']];
            }
        }

        if ($maxPrice !== null) {
            $attempts[] = [null, null, $category === null ? ['budget_removed'] : ['category_removed', 'budget_removed']];
        }

        $requested = ['max_price' => $maxPrice, 'category' => $category];

        foreach ($attempts as [$budget, $categoryFilter, $relaxed]) {
            $products = $this->rank($vector, $queryEn, $originalQuery, $budget, $categoryFilter, cheapestFirst: in_array('budget_removed', $relaxed, true));

            if ($products !== []) {
                $topScore = $products[0]['score'];

                return [
                    'products' => $products,
                    'match_quality' => $relaxed === [] && $topScore >= Config::float('chatbot.search_match_threshold') ? 'exact' : 'closest',
                    'top_score' => $topScore,
                    'requested_filters' => $requested,
                    'applied_filters' => ['max_price' => $budget, 'category' => $categoryFilter],
                    'relaxed_filters' => $relaxed,
                ];
            }
        }

        return $this->noResults($requested);
    }

    /**
     * @param  Filters  $requested
     * @return SearchResponse
     */
    private function noResults(array $requested): array
    {
        return [
            'products' => [],
            'match_quality' => null,
            'top_score' => null,
            'requested_filters' => $requested,
            'applied_filters' => $requested,
            'relaxed_filters' => [],
        ];
    }

    /**
     * @param  list<float>  $vector
     * @return list<SearchResult>
     */
    private function rank(array $vector, string $queryEn, string $originalQuery, ?float $maxPrice, ?string $category, bool $cheapestFirst): array
    {
        $inputs = DB::query()->selectRaw(<<<'SQL'
            CAST(? AS vector) AS query_vector,
            CAST(? AS text) AS english_text,
            CAST(? AS text) AS original_text,
            CAST(? AS numeric) AS max_price,
            CAST(? AS boolean) AS cheapest_first,
            CAST(? AS double precision) AS trigram_weight
            SQL, [json_encode($vector, JSON_THROW_ON_ERROR), $queryEn, $originalQuery, $maxPrice, $cheapestFirst, Config::float('chatbot.search_trigram_weight')]);

        $products = Product::query()
            ->crossJoinSub($inputs, 'search_input')
            ->joinLateral(SearchProductVariants::summary(), 'variant_summary')
            ->select(['products.id as product_id', 'variant_summary.variants', 'variant_summary.min_price', 'variant_summary.max_price'])
            ->selectRaw(<<<'SQL'
                LEAST(1,
                    0.70 * COALESCE(NULLIF(
                        1 - (products.embedding <=> search_input.query_vector) / 2,
                        'NaN'::double precision
                    ), 0)
                    + (0.30 - search_input.trigram_weight) * GREATEST(
                        0,
                        ts_rank(products.search_tsv, plainto_tsquery('pg_catalog.simple', search_input.english_text), 32),
                        ts_rank(products.search_tsv, plainto_tsquery('pg_catalog.simple', search_input.original_text), 32)
                    )
                    + search_input.trigram_weight * GREATEST(
                        word_similarity(search_input.english_text, products.name || ' ' || COALESCE(products.search_aliases, '')),
                        word_similarity(search_input.original_text, products.name || ' ' || COALESCE(products.search_aliases, ''))
                    )
                    + 0.05 * LEAST(2, variant_summary.match_count)
                ) AS score
                SQL)
            ->where('products.is_active', true);

        if ($category !== null && $category !== '') {
            $matchesCategory = fn ($query) => $query
                ->whereRaw('lower(name) = lower(?)', [$category])
                ->orWhereRaw('lower(slug) = lower(?)', [$category]);

            $products->whereHas('category', fn ($query) => $query
                ->where($matchesCategory)
                ->orWhereHas('parent', $matchesCategory));
        }

        if ($cheapestFirst) {
            $products->orderBy('variant_summary.min_price');
        }

        $ranked = $products->orderByDesc('score')
            ->orderBy('products.id')
            ->limit(8)
            ->toBase()
            ->get();

        $results = [];
        foreach ($ranked as $row) {
            /** @var non-empty-list<Variant> $variants */
            $variants = json_decode($row->variants, true, flags: JSON_THROW_ON_ERROR);

            $results[] = [
                'product_id' => (int) $row->product_id,
                'score' => (float) $row->score,
                'matched_variant_id' => $variants[0]['variant_id'],
                'price_range' => ['min' => (string) $row->min_price, 'max' => (string) $row->max_price],
                'variants' => $variants,
            ];
        }

        return $results;
    }
}
