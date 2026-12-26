<?php

namespace App\Jobs;

use App\Chatbot\ChatbotKeyHealth;
use App\Chatbot\EmbeddingClient;
use App\Chatbot\EmbeddingPurpose;
use App\Chatbot\ProviderException;
use App\Chatbot\ProviderFailure;
use App\Models\ChatbotSettings;
use Illuminate\Contracts\Queue\ShouldBeUniqueUntilProcessing;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Illuminate\Support\Facades\DB;

final class EmbedKnowledgeJob implements ShouldBeUniqueUntilProcessing, ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    public int $timeout = 45;

    public int $uniqueFor = 3600;

    public function __construct(public readonly int $entryId)
    {
        $this->onQueue(EmbedProductJob::QUEUE);
    }

    public function uniqueId(): string
    {
        return (string) $this->entryId;
    }

    /** @return list<WithoutOverlapping> */
    public function middleware(): array
    {
        return [(new WithoutOverlapping($this->uniqueId()))->releaseAfter(30)->expireAfter(60)];
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [15, 60, 180, 300];
    }

    public function handle(EmbeddingClient $client): void
    {
        $settings = ChatbotSettings::query()->useWritePdo()->findOrFail(1);
        $key = $settings->api_key;

        if ($key === null || ! $settings->hasValidatedKey()) {
            return;
        }

        $entry = DB::table('chatbot_knowledge')->useWritePdo()->where('id', $this->entryId)
            ->where('is_active', true)->whereNull('embedding')->first(['title', 'content']);

        if ($entry === null) {
            return;
        }

        $model = $settings->embeddingModel();

        try {
            $text = trim($entry->title)."\n".trim($entry->content);
            $embedding = ChatbotKeyHealth::using($settings, fn () => $client->embed($key, $model, $text, EmbeddingPurpose::Document));

            if (count($embedding) !== EmbeddingClient::DIMENSIONS) {
                throw new ProviderException(ProviderFailure::InvalidResponse);
            }
        } catch (ProviderException $exception) {
            if ($exception->failure->isTransient()) {
                throw $exception;
            }

            $this->fail($exception);

            return;
        }

        DB::transaction(function () use ($settings, $model, $entry, $embedding): void {
            $current = ChatbotSettings::query()->lockForUpdate()->findOrFail(1);

            if ($current->embeddingModel() !== $model
                || $current->getRawOriginal('api_key') !== $settings->getRawOriginal('api_key')
                || ! $current->hasValidatedKey()) {
                return;
            }

            $changed = DB::table('chatbot_knowledge')->where('id', $this->entryId)
                ->where('is_active', true)->whereNull('embedding')
                ->where('title', $entry->title)->where('content', $entry->content)
                ->update(['embedding' => json_encode($embedding, JSON_THROW_ON_ERROR)]);

            if ($changed > 0 && $current->embedding_model === null) {
                $current->embedding_model = $model;
                $current->save();
            }
        }, attempts: 3);
    }
}
