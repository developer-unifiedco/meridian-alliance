<?php

namespace App\Chatbot;

use SensitiveParameter;

interface EmbeddingClient
{
    public const int DIMENSIONS = 768;

    /**
     * @return list<float> A unit vector for cosine search.
     *
     * @throws ProviderException
     */
    public function embed(
        #[SensitiveParameter] string $apiKey,
        string $model,
        string $text,
        EmbeddingPurpose $purpose,
    ): array;
}
