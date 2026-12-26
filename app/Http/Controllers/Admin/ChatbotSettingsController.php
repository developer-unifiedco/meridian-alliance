<?php

namespace App\Http\Controllers\Admin;

use App\Chatbot\EmbeddingClient;
use App\Chatbot\EmbeddingPurpose;
use App\Chatbot\ProviderException;
use App\Http\Controllers\Controller;
use App\Jobs\BackfillProductEmbeddingsJob;
use App\Jobs\EmbedKnowledgeJob;
use App\Jobs\ReindexChatbotJob;
use App\Models\Admin;
use App\Models\ChatbotReindexRun;
use App\Models\ChatbotSettings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use SensitiveParameter;

class ChatbotSettingsController extends Controller
{
    public function edit(Request $request): Response
    {
        $this->requireActiveAdmin($request);

        return Inertia::render('admin/chatbot-settings', [
            'settings' => function (): array {
                $settings = ChatbotSettings::current();
                $key = $settings->api_key;

                return [
                    'enabled' => $settings->enabled,
                    'maskedKey' => $key === null ? null : '••••••'.(strlen($key) >= 8 ? substr($key, -4) : ''),
                    'keyValidated' => $settings->hasValidatedKey(),
                    'chatModel' => $settings->chatModel(),
                    'embeddingModel' => $settings->embeddingModel(),
                    'greeting' => $settings->greetingText(),
                    'dailyMessageCap' => $settings->dailyMessageCap(),
                ];
            },
            'reindexRun' => fn () => ChatbotReindexRun::query()->latest('id')->useWritePdo()->first()?->statusPayload(),
            'knowledge' => fn () => [
                'entries' => DB::table('chatbot_knowledge')->useWritePdo()->latest('id')->get(['id', 'title', 'content', 'is_active']),
                'maxEntries' => Config::integer('chatbot.knowledge.max_entries'),
                'maxTitleCharacters' => Config::integer('chatbot.knowledge.max_title_characters'),
                'maxContentCharacters' => Config::integer('chatbot.knowledge.max_content_characters'),
            ],
            'defaults' => [
                'chatModel' => Config::string('chatbot.models.chat'),
                'embeddingModel' => Config::string('chatbot.models.embedding'),
            ],
        ]);
    }

    public function reindex(Request $request): RedirectResponse
    {
        $this->requireActiveAdmin($request);

        DB::transaction(function (): void {
            $settings = ChatbotSettings::query()->lockForUpdate()->findOrFail(1);

            if (! $settings->hasValidatedKey()) {
                throw ValidationException::withMessages(['reindex' => 'Validate a Gemini API key before re-indexing.']);
            }

            $latest = ChatbotReindexRun::query()->latest('id')->lockForUpdate()->first();

            if ($latest?->isActive()) {
                $expiry = $latest->expiredMessage();

                if ($expiry === null) {
                    return;
                }

                $latest->update(['status' => 'failed', 'error' => $expiry, 'finished_at' => now()]);
            }

            $run = ChatbotReindexRun::query()->create(['status' => 'queued']);

            // The dedicated database queue writes the job on the same connection and transaction.
            Bus::dispatch(new ReindexChatbotJob($run->id));
        });

        return to_route('admin.chatbot.edit', status: 303);
    }

    public function update(Request $request, EmbeddingClient $embeddings): RedirectResponse
    {
        $this->requireActiveAdmin($request);
        $modelRules = ['required', 'string', 'max:255', 'regex:/\A[A-Za-z0-9][A-Za-z0-9._-]*\z/'];
        $request->validate([
            'chat_model' => $modelRules,
            'embedding_model' => $modelRules,
            'greeting' => ['required', 'string', 'max:500'],
            'daily_message_cap' => ['required', 'integer', 'min:1', 'max:2147483647'],
        ], [
            'chat_model.regex' => 'Enter a model ID such as gemini-3.5-flash-lite.',
            'embedding_model.regex' => 'Enter a model ID such as gemini-embedding-001.',
        ]);

        $embeddingModel = $request->string('embedding_model')->toString();
        $snapshot = ChatbotSettings::current();
        $embeddingChanged = $embeddingModel !== $snapshot->embeddingModel();

        if ($embeddingChanged) {
            $this->requireUnindexedCatalogue($snapshot);
        }
        $revalidated = false;

        if ($embeddingChanged && $snapshot->api_key !== null) {
            $this->validateKey($embeddings, $snapshot->api_key, $embeddingModel, 'embedding_model');
            $revalidated = true;
        }

        DB::transaction(function () use ($request, $snapshot, $embeddingModel, $embeddingChanged, $revalidated): void {
            $settings = ChatbotSettings::query()->lockForUpdate()->findOrFail(1);
            $this->ensureConnectionUnchanged($snapshot, $settings, 'embedding_model');

            if ($embeddingChanged) {
                $this->requireUnindexedCatalogue($settings);
            }

            $settings->chat_model = $request->string('chat_model')->toString();
            $settings->embedding_model = $embeddingModel;
            $settings->greeting = $request->string('greeting')->trim()->toString();
            $settings->daily_message_cap = $request->integer('daily_message_cap');

            if ($revalidated) {
                $settings->markKeyValidated();
            } elseif ($embeddingChanged) {
                $settings->key_validated_at = null;
                $settings->enabled = false;
            }

            $settings->save();

            if ($revalidated) {
                $this->scheduleEmbeddingBackfill();
            }
        });

        return to_route('admin.chatbot.edit', status: 303);
    }

    public function updateKey(Request $request, EmbeddingClient $embeddings): RedirectResponse
    {
        $this->requireActiveAdmin($request);
        $candidate = $request->input('api_key');
        unset($request['api_key']);

        Validator::make(['api_key' => $candidate], [
            'api_key' => ['required', 'string', 'min:12', 'max:512', 'regex:/\A[!-~]+\z/'],
        ], [
            'api_key.regex' => 'Paste a Gemini API key without spaces or line breaks.',
        ])->validate();

        $key = (string) $candidate;
        $snapshot = ChatbotSettings::current();
        $this->validateKey($embeddings, $key, $snapshot->embeddingModel(), 'api_key');

        DB::transaction(function () use ($snapshot, $key): void {
            $settings = ChatbotSettings::query()->lockForUpdate()->findOrFail(1);
            $this->ensureConnectionUnchanged($snapshot, $settings, 'api_key');
            $settings->api_key = $key;
            $settings->markKeyValidated();
            $settings->save();

            $this->scheduleEmbeddingBackfill();
        });

        return to_route('admin.chatbot.edit', status: 303);
    }

    public function updateEnabled(Request $request): RedirectResponse
    {
        $this->requireActiveAdmin($request);
        $request->validate(['enabled' => ['required', 'boolean']]);
        $enabled = $request->boolean('enabled');

        DB::transaction(function () use ($enabled): void {
            $settings = ChatbotSettings::query()->lockForUpdate()->findOrFail(1);

            if ($enabled && ! $settings->hasValidatedKey()) {
                throw ValidationException::withMessages(['enabled' => 'Validate a Gemini API key before turning on the chatbot.']);
            }

            $settings->enabled = $enabled;
            $settings->save();
        });

        return to_route('admin.chatbot.edit', status: 303);
    }

    private function scheduleEmbeddingBackfill(): void
    {
        DB::afterCommit(function (): void {
            BackfillProductEmbeddingsJob::dispatch();

            $missing = DB::table('chatbot_knowledge')->useWritePdo()->where('is_active', true)->whereNull('embedding');
            foreach ($missing->pluck('id') as $entry) {
                EmbedKnowledgeJob::dispatch((int) $entry);
            }
        });
    }

    private function requireActiveAdmin(Request $request): void
    {
        $admin = $request->user('admin');

        abort_unless($admin instanceof Admin && $admin->is_active, 403);
    }

    private function validateKey(EmbeddingClient $embeddings, #[SensitiveParameter] string $key, string $model, string $field): void
    {
        try {
            $embeddings->embed($key, $model, 'Shopping assistant connection test', EmbeddingPurpose::Document);
        } catch (ProviderException $exception) {
            throw ValidationException::withMessages([$field => $exception->getMessage()]);
        }
    }

    private function requireUnindexedCatalogue(ChatbotSettings $settings): void
    {
        if ($settings->hasIndexedEmbeddings()) {
            throw ValidationException::withMessages([
                'embedding_model' => 'The embedding model is locked while indexed data exists. Run chatbot:reindex with --embedding-model to change it.',
            ]);
        }
    }

    private function ensureConnectionUnchanged(ChatbotSettings $snapshot, ChatbotSettings $settings, string $field): void
    {
        if ($settings->embeddingModel() !== $snapshot->embeddingModel() || $settings->getRawOriginal('api_key') !== $snapshot->getRawOriginal('api_key')) {
            throw ValidationException::withMessages([$field => 'The Gemini connection changed while saving. Try again with the latest settings.']);
        }
    }
}
