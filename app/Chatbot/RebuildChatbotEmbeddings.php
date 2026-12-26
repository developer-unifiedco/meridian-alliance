<?php

namespace App\Chatbot;

use App\Models\ChatbotSettings;
use App\Models\Product;
use Closure;
use DomainException;
use Generator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;
use Throwable;

final readonly class RebuildChatbotEmbeddings
{
    private const int POSTGRES_LOCK = 1770810531;

    public function __construct(private EmbeddingClient $client, private BuildProductEmbeddingText $buildProductText) {}

    /**
     * @param  Closure(string, int, int, string): void  $progress
     */
    public function run(?string $requestedModel, Closure $progress): void
    {
        if (DB::connection()->getDriverName() === 'pgsql') {
            $this->withPostgresLock(fn () => $this->rebuild($requestedModel, $progress));

            return;
        }

        $lock = Cache::lock('chatbot:reindex', 3600);

        if (! $lock->get()) {
            throw new DomainException('A re-index is already running. Try again when it finishes.');
        }

        try {
            $this->rebuild($requestedModel, $progress);
        } finally {
            $lock->release();
        }
    }

    /** @param  Closure(): void  $rebuild */
    private function withPostgresLock(Closure $rebuild): void
    {
        $database = DB::connection();
        $key = [self::POSTGRES_LOCK];

        if (! $database->scalar('SELECT pg_try_advisory_lock(?::bigint)', $key, false)) {
            throw new DomainException('A re-index is already running. Try again when it finishes.');
        }

        try {
            $rebuild();
        } finally {
            $database->scalar('SELECT pg_advisory_unlock(?::bigint)', $key, false);
        }
    }

    /**
     * @param  Closure(string, int, int, string): void  $progress
     */
    private function rebuild(?string $requestedModel, Closure $progress): void
    {
        $snapshot = ChatbotSettings::current();
        $key = $snapshot->api_key;

        if ($key === null || ! $snapshot->hasValidatedKey()) {
            throw new DomainException('Save a validated Gemini API key before re-indexing.');
        }

        $model = $requestedModel ?? $snapshot->embeddingModel();
        $stage = fopen('php://temp', 'w+b');

        if ($stage === false) {
            throw new DomainException('Could not open temporary storage for re-indexing.');
        }

        $count = 0;
        $total = Product::query()->count() + DB::table('chatbot_knowledge')->where('is_active', true)->count();

        try {
            $progress('preparing', $count, $total, $model);

            if ($model !== $snapshot->embeddingModel()) {
                $this->embed($snapshot, $key, $model, 'Shopping assistant connection test');
            }

            foreach ($this->records() as [$table, $id, $text]) {
                $vector = $this->embed($snapshot, $key, $model, $text);
                $record = json_encode([$table, $id, hash('sha256', $text), $vector], JSON_THROW_ON_ERROR)."\n";

                if (fwrite($stage, $record) !== strlen($record)) {
                    throw new DomainException('Could not stage the rebuilt embeddings. Check available temporary storage.');
                }

                $count++;

                if ($count === 1 || $count % 5 === 0) {
                    $progress('preparing', $count, max($count, $total), $model);
                }
            }

            if ($count === 0 && $model === $snapshot->embeddingModel()) {
                $this->embed($snapshot, $key, $model, 'Shopping assistant connection test');
            }

            $progress('publishing', $count, $count, $model);
            $this->publish($snapshot, $model, $stage, fn () => $progress('completed', $count, $count, $model));
        } finally {
            fclose($stage);
        }
    }

    /**
     * @return Generator<int, array{string, int, string}>
     */
    private function records(): Generator
    {
        foreach (Product::query()->with(['category.parent', 'variants'])->lazyById(100) as $product) {
            yield ['products', $product->id, ($this->buildProductText)($product)];
        }

        $knowledge = DB::table('chatbot_knowledge')
            ->select(['id', 'title', 'content'])
            ->where('is_active', true);

        foreach ($knowledge->lazyById(100) as $entry) {
            yield ['chatbot_knowledge', (int) $entry->id, trim($entry->title)."\n".trim($entry->content)];
        }
    }

    /**
     * @return list<float>
     */
    private function embed(ChatbotSettings $settings, #[SensitiveParameter] string $key, string $model, string $text): array
    {
        return retry(
            [500, 2000],
            function () use ($settings, $key, $model, $text): array {
                $vector = ChatbotKeyHealth::using($settings, fn () => $this->client->embed($key, $model, $text, EmbeddingPurpose::Document));

                if (count($vector) !== EmbeddingClient::DIMENSIONS) {
                    throw new ProviderException(ProviderFailure::InvalidResponse);
                }

                return $vector;
            },
            when: fn (Throwable $exception): bool => $exception instanceof ProviderException
                && $exception->failure->isTransient(),
        );
    }

    /**
     * @param  resource  $stage
     */
    private function publish(
        ChatbotSettings $snapshot,
        string $model,
        $stage,
        Closure $completed,
    ): void {
        DB::transaction(function () use ($snapshot, $model, $stage, $completed): void {
            $settings = ChatbotSettings::query()->lockForUpdate()->findOrFail(1);

            if ($settings->embeddingModel() !== $snapshot->embeddingModel()
                || $settings->getRawOriginal('api_key') !== $snapshot->getRawOriginal('api_key')
                || ! $settings->hasValidatedKey()) {
                throw new DomainException('The Gemini connection changed during re-indexing. Run the command again.');
            }

            // Only publication holds write locks. Catalogue readers can continue using the previous index.
            if (DB::connection()->getDriverName() === 'pgsql') {
                DB::statement('LOCK TABLE categories, products, product_variants, chatbot_knowledge IN SHARE ROW EXCLUSIVE MODE');
            }

            rewind($stage);
            $publishedAt = now();

            foreach ($this->records() as [$table, $id, $text]) {
                $hash = hash('sha256', $text);
                $line = fgets($stage);

                if ($line === false) {
                    throw new DomainException('Products or store knowledge changed during re-indexing. Run the command again.');
                }

                [$stagedTable, $stagedId, $stagedHash, $vector] = json_decode($line, true, flags: JSON_THROW_ON_ERROR);

                if ([$stagedTable, $stagedId, $stagedHash] !== [$table, $id, $hash]) {
                    throw new DomainException('Products or store knowledge changed during re-indexing. Run the command again.');
                }

                $values = ['embedding' => json_encode($vector, JSON_THROW_ON_ERROR)];

                if ($table === 'products') {
                    $values['embedding_hash'] = $hash;
                    $values['embedded_at'] = $publishedAt;
                }

                DB::table($table)->where('id', $id)->update($values);
            }

            if (fgets($stage) !== false) {
                throw new DomainException('Products or store knowledge changed during re-indexing. Run the command again.');
            }

            DB::table('chatbot_knowledge')->where('is_active', false)->whereNotNull('embedding')->update(['embedding' => null]);

            $settings->embedding_model = $model;
            $settings->markKeyValidated($publishedAt);
            $settings->save();
            $completed();
        }, attempts: 3);
    }
}
