<?php

namespace App\Chatbot\Gemini;

use App\Chatbot\ProviderException;
use App\Chatbot\ProviderFailure;
use GuzzleHttp\Exception\ConnectTimeoutException;
use GuzzleHttp\Exception\NetworkTimeoutException;
use GuzzleHttp\Exception\ResponseTimeoutException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use SensitiveParameter;
use stdClass;

final class GeminiTransport
{
    private const string BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models/';

    /**
     * @param  'embedContent'|'batchEmbedContents'|'generateContent'  $operation
     * @param  array<string, mixed>  $payload
     */
    public function post(
        #[SensitiveParameter] string $apiKey,
        string $model,
        string $operation,
        array $payload,
    ): stdClass {
        if ($apiKey === '' || preg_match('/[\x00-\x20\x7f]/', $apiKey) === 1) {
            throw new ProviderException(ProviderFailure::Authentication);
        }

        if (preg_match('/\A[A-Za-z0-9][A-Za-z0-9._-]{0,254}\z/', $model) !== 1) {
            throw new ProviderException(ProviderFailure::InvalidRequest);
        }

        try {
            $response = Http::asJson()
                ->acceptJson()
                ->withHeaders(['x-goog-api-key' => $apiKey])
                ->withoutRedirecting()
                ->connectTimeout(5)
                ->timeout(20)
                ->post(self::BASE_URL.$model.':'.$operation, $payload);
        } catch (ConnectionException $exception) {
            $cause = $exception->getPrevious();
            $timedOut = $cause instanceof ConnectTimeoutException
                || $cause instanceof NetworkTimeoutException
                || $cause instanceof ResponseTimeoutException;

            throw new ProviderException($timedOut ? ProviderFailure::Timeout : ProviderFailure::Unavailable);
        } catch (RequestException $exception) {
            throw $this->failure($exception->response);
        }

        if (! $response->successful()) {
            throw $this->failure($response);
        }

        $body = $response->object();

        if (! $body instanceof stdClass) {
            throw new ProviderException(ProviderFailure::InvalidResponse, $response->status());
        }

        return $body;
    }

    private function failure(#[SensitiveParameter] Response $response): ProviderException
    {
        $status = $response->status();
        $providerStatus = $response->json('error.status');
        $details = $response->json('error.details');
        $reasons = is_array($details) ? array_filter(array_column($details, 'reason'), is_string(...)) : [];
        $message = $response->json('error.message');

        // Some permission errors concern billing or project access, so keep them separate from revoked keys.
        $keyRejected = array_intersect($reasons, ['API_KEY_INVALID', 'API_KEY_EXPIRED', 'API_KEY_REVOKED', 'API_KEY_BLOCKED', 'API_KEY_LEAKED']) !== []
            || ($status === 403 && is_string($message) && str_contains(strtolower($message), 'api key was reported as leaked'));

        $failure = match (true) {
            $status === 429 || $providerStatus === 'RESOURCE_EXHAUSTED' => ProviderFailure::Quota,
            in_array($status, [408, 504], true) || $providerStatus === 'DEADLINE_EXCEEDED' => ProviderFailure::Timeout,
            $status === 401 || $providerStatus === 'UNAUTHENTICATED' || $keyRejected => ProviderFailure::Authentication,
            $status === 403 || $providerStatus === 'PERMISSION_DENIED' => ProviderFailure::AccessDenied,
            $status >= 500 => ProviderFailure::Unavailable,
            default => ProviderFailure::InvalidRequest,
        };

        return new ProviderException($failure, $status);
    }
}
