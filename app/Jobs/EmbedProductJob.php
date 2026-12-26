<?php

namespace App\Jobs;

use App\Chatbot\BuildProductEmbeddingText;
use App\Chatbot\ChatbotKeyHealth;
use App\Chatbot\EmbeddingClient;
use App\Chatbot\EmbeddingPurpose;
use App\Chatbot\ProviderException;
use App\Chatbot\ProviderFailure;
use App\Models\ChatbotSettings;
use App\Models\Product;
use Illuminate\Contracts\Queue\ShouldBeUniqueUntilProcessing;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Illuminate\Support\Facades\DB;

final class EmbedProductJob implements ShouldBeUniqueUntilProcessing, ShouldQueue
{
    use Queueable;

    public const string QUEUE = 'chatbot-embeddings';

    public int $tries = 5;

    public int $timeout = 45;

    public int $uniqueFor = 3600;

    public function __construct(public readonly int $productId)
    {
        $this->onQueue(self::QUEUE);
    }

    public function uniqueId(): string
    {
        return (string) $this->productId;
    }

    /**
     * @return list<WithoutOverlapping>
     */
    public function middleware(): array
    {
        return [(new WithoutOverlapping($this->uniqueId()))->releaseAfter(30)->expireAfter(60)];
    }

    /**
     * @return list<int>
     */
    public function backoff(): array
    {
        return [15, 60, 180, 300];
    }

    public function handle(EmbeddingClient $client, BuildProductEmbeddingText $buildText): void
    {
        $settings = ChatbotSettings::current();
        $key = $settings->api_key;

        if ($key === null || ! $settings->hasValidatedKey()) {
            return;
        }

        $product = Product::query()->find($this->productId);

        if ($product === null) {
            return;
        }

        $text = $buildText($product);
        $hash = hash('sha256', $text);

        if ($product->hasEmbeddingFor($hash)) {
            return;
        }

        $model = $settings->embeddingModel();

        try {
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

        DB::transaction(function () use ($model, $hash, $embedding, $buildText): void {
            $settings = ChatbotSettings::query()->lockForUpdate()->findOrFail(1);

            if ($settings->embeddingModel() !== $model || ! $settings->hasValidatedKey()) {
                return;
            }

            $product = Product::query()->lockForUpdate()->find($this->productId);

            if ($product === null || $product->hasEmbeddingFor($hash) || hash('sha256', $buildText($product)) !== $hash) {
                return;
            }

            // Persist the effective default alongside the first vector so later config defaults cannot change its model.
            if ($settings->embedding_model === null) {
                $settings->embedding_model = $model;
                $settings->save();
            }

            DB::table('products')->where('id', $this->productId)->update([
                'embedding' => json_encode($embedding, JSON_THROW_ON_ERROR),
                'embedding_hash' => $hash,
                'embedded_at' => now(),
            ]);
        }, attempts: 3);
    }
}
