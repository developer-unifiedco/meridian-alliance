<?php

namespace App\Chatbot\Gemini;

use App\Chatbot\EmbeddingClient;
use App\Chatbot\EmbeddingPurpose;
use App\Chatbot\ProviderException;
use App\Chatbot\ProviderFailure;
use SensitiveParameter;

final readonly class GeminiEmbeddingClient implements EmbeddingClient
{
    public function __construct(private GeminiTransport $transport) {}

    public function embed(
        #[SensitiveParameter] string $apiKey,
        string $model,
        string $text,
        EmbeddingPurpose $purpose,
    ): array {
        if (trim($text) === '') {
            throw new ProviderException(ProviderFailure::InvalidRequest);
        }

        $response = $this->transport->post($apiKey, $model, 'embedContent', [
            'model' => 'models/'.$model,
            'content' => ['parts' => [['text' => $text]]],
            'taskType' => match ($purpose) {
                EmbeddingPurpose::Document => 'RETRIEVAL_DOCUMENT',
                EmbeddingPurpose::Query => 'RETRIEVAL_QUERY',
            },
            'outputDimensionality' => self::DIMENSIONS,
        ]);

        $values = $response->embedding->values ?? null;

        if (! is_array($values) || ! array_is_list($values) || count($values) !== self::DIMENSIONS) {
            throw new ProviderException(ProviderFailure::InvalidResponse);
        }

        $squaredNorm = 0.0;

        foreach ($values as $value) {
            if (! is_int($value) && ! is_float($value)) {
                throw new ProviderException(ProviderFailure::InvalidResponse);
            }

            $squaredNorm += $value * $value;
        }

        if (! is_finite($squaredNorm) || $squaredNorm <= 0) {
            throw new ProviderException(ProviderFailure::InvalidResponse);
        }

        // Gemini Embedding 001 returns unnormalized vectors at reduced dimensions.
        $norm = sqrt($squaredNorm);

        return array_map(static fn (int|float $value): float => $value / $norm, $values);
    }
}
