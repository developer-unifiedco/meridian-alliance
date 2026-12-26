<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * @property bool $enabled
 * @property string|null $api_key
 * @property string|null $chat_model
 * @property string|null $embedding_model
 * @property string|null $greeting
 * @property CarbonImmutable|null $key_validated_at
 * @property int $key_auth_failures
 * @property CarbonImmutable|null $key_auth_window_started_at
 * @property int|null $daily_message_cap
 */
#[Fillable(['chat_model', 'embedding_model'])]
class ChatbotSettings extends Model
{
    protected $table = 'chatbot_settings';

    protected $hidden = ['api_key'];

    public $incrementing = false;

    public static function current(): self
    {
        return self::query()->findOrFail(1);
    }

    /** @return array{enabled: bool, greeting: string} */
    public static function storefrontConfig(): array
    {
        $settings = Schema::hasTable('chatbot_settings')
            ? self::query()->useWritePdo()->find(1, ['enabled', 'api_key', 'key_validated_at', 'greeting'])
            : null;

        return [
            'enabled' => $settings?->isUsable() ?? false,
            'greeting' => $settings?->greetingText() ?? Config::string('chatbot.greeting'),
        ];
    }

    public function chatModel(): string
    {
        return $this->chat_model ?? Config::string('chatbot.models.chat');
    }

    public function embeddingModel(): string
    {
        return $this->embedding_model ?? Config::string('chatbot.models.embedding');
    }

    public function hasIndexedEmbeddings(): bool
    {
        return DB::table('products')->whereNotNull('embedding')->exists()
            || DB::table('chatbot_knowledge')->whereNotNull('embedding')->exists();
    }

    public function hasValidatedKey(): bool
    {
        return $this->key_validated_at !== null && filled($this->api_key);
    }

    public function markKeyValidated(?CarbonInterface $at = null): void
    {
        $this->key_validated_at = $at ?? now();
        $this->key_auth_failures = 0;
        $this->key_auth_window_started_at = null;
    }

    public function isUsable(): bool
    {
        try {
            return $this->enabled && $this->hasValidatedKey();
        } catch (DecryptException) {
            return false;
        }
    }

    public function greetingText(): string
    {
        if ($this->greeting === null || preg_match('/\b(luna|zyluna|nafeesathul|perfumes?|fragrances?)\b/i', $this->greeting)) {
            return Config::string('chatbot.greeting');
        }

        return $this->greeting;
    }

    public function dailyMessageCap(): int
    {
        return $this->daily_message_cap ?? Config::integer('chatbot.daily_message_cap');
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'api_key' => 'encrypted',
            'daily_message_cap' => 'integer',
            'enabled' => 'boolean',
            'key_validated_at' => 'immutable_datetime',
            'key_auth_failures' => 'integer',
            'key_auth_window_started_at' => 'immutable_datetime',
        ];
    }
}
