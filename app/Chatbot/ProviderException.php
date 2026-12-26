<?php

namespace App\Chatbot;

use RuntimeException;

final class ProviderException extends RuntimeException
{
    public function __construct(
        public readonly ProviderFailure $failure,
        public readonly ?int $httpStatus = null,
    ) {
        parent::__construct(match ($failure) {
            ProviderFailure::Authentication => 'The AI provider rejected the API key.',
            ProviderFailure::AccessDenied => 'The AI provider denied access. Check project and API key permissions.',
            ProviderFailure::Quota => 'The AI provider rate limit or quota was reached.',
            ProviderFailure::Timeout => 'The AI provider request timed out.',
            ProviderFailure::Unavailable => 'The AI provider is temporarily unavailable.',
            ProviderFailure::InvalidRequest => 'The AI provider could not accept the request. Check the selected model and settings.',
            ProviderFailure::InvalidResponse => 'The AI provider returned an unexpected response.',
            ProviderFailure::Blocked => 'The AI provider blocked the reply.',
        });
    }
}
