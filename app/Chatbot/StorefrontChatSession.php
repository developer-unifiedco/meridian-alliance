<?php

namespace App\Chatbot;

use App\Models\User;
use App\Support\ShoppingCountry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Config;
use Ramsey\Uuid\Uuid;

final readonly class StorefrontChatSession
{
    private function __construct(private string $browserSession, public ?int $customerId, private ?string $countryCode) {}

    public static function fromRequest(Request $request): self
    {
        $customer = $request->user('web');

        return new self($request->session()->getId(), $customer instanceof User ? $customer->id : null, ShoppingCountry::fromRequest($request)->current?->code);
    }

    public function serverUuid(string $clientUuid): string
    {
        $binding = $this->hash($this->identity().':'.strtolower($clientUuid));

        return Uuid::uuid5(Uuid::NAMESPACE_OID, $binding)->toString();
    }

    public function storageScope(): string
    {
        return $this->hash('chat-history:'.$this->identity());
    }

    private function identity(): string
    {
        return $this->browserSession.':'.($this->customerId ?? 'guest').':'.($this->countryCode ?? 'unavailable');
    }

    private function hash(string $data): string
    {
        return hash_hmac('sha256', $data, Config::string('app.key'));
    }
}
