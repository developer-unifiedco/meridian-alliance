<?php

namespace App\Chatbot;

enum ProviderFailure
{
    case Authentication;
    case AccessDenied;
    case Quota;
    case Timeout;
    case Unavailable;
    case InvalidRequest;
    case InvalidResponse;
    case Blocked;

    public function isTransient(): bool
    {
        return in_array($this, [self::Quota, self::Timeout, self::Unavailable], true);
    }
}
