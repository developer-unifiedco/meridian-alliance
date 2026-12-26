<?php

namespace App\Chatbot;

use App\Models\ChatbotSettings;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;

/** @phpstan-type Entry array{id: int, title: string, content: string, revision: int} */
class SearchStoreInfo
{
    public function __construct(private readonly EmbeddingClient $embeddings) {}

    /** @return list<Entry> */
    public function __invoke(string $query, string $originalQuery = ''): array
    {
        $query = trim($query);
        $originalQuery = trim($originalQuery) ?: $query;

        if ($query === '' || DB::connection()->getDriverName() !== 'pgsql' || ! $this->eligibleEntries()->exists()) {
            return [];
        }

        $settings = ChatbotSettings::query()->useWritePdo()->findOrFail(1);

        for ($attempt = 0; $attempt < 2; $attempt++) {
            $key = $settings->api_key;
            if ($key === null || ! $settings->hasValidatedKey()) {
                return [];
            }

            $model = $settings->embeddingModel();
            $vector = ChatbotKeyHealth::using($settings, fn () => $this->embeddings->embed($key, $model, $query, EmbeddingPurpose::Query));

            if (count($vector) !== EmbeddingClient::DIMENSIONS) {
                throw new ProviderException(ProviderFailure::InvalidResponse);
            }

            $result = DB::transaction(function () use ($model, $vector, $query, $originalQuery): array|ChatbotSettings {
                // Re-indexing publishes the vectors and model under this same settings lock.
                $current = ChatbotSettings::query()->sharedLock()->findOrFail(1);

                if ($current->embeddingModel() !== $model || ! $current->hasValidatedKey()) {
                    return $current;
                }

                return $this->rank($vector, $query, $originalQuery);
            });

            if (is_array($result)) {
                return $result;
            }

            $settings = $result;
        }

        return [];
    }

    private function eligibleEntries(): Builder
    {
        return DB::table('chatbot_knowledge')->useWritePdo()->where('is_active', true)->whereNotNull('embedding');
    }

    /**
     * @param  list<float>  $vector
     * @return list<Entry>
     */
    private function rank(array $vector, string $query, string $originalQuery): array
    {
        $input = DB::query()->selectRaw(<<<'SQL'
            CAST(? AS vector) AS query_vector,
            CAST(? AS text) AS english_text,
            CAST(? AS text) AS original_text
            SQL, [json_encode($vector, JSON_THROW_ON_ERROR), $query, $originalQuery]);

        $rows = $this->eligibleEntries()->crossJoinSub($input, 'search_input')
            ->whereRaw('(embedding <=> search_input.query_vector) <= 1 - CAST(? AS double precision)', [Config::float('chatbot.knowledge.min_similarity')])
            ->orderByRaw(<<<'SQL'
                0.90 * (1 - (embedding <=> search_input.query_vector))
                + 0.10 * GREATEST(
                    word_similarity(title, search_input.english_text),
                    word_similarity(title, search_input.original_text)
                ) DESC
                SQL)
            ->orderBy('id')
            ->limit(3)
            ->get(['id', 'title', 'content', 'revision']);

        $entries = [];
        foreach ($rows as $row) {
            $entries[] = ['id' => (int) $row->id, 'title' => (string) $row->title, 'content' => (string) $row->content, 'revision' => (int) $row->revision];
        }

        return $entries;
    }
}
