<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\EmbedKnowledgeJob;
use App\Models\Admin;
use App\Models\ChatbotSettings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ChatbotKnowledgeController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $data = $this->validatedEntry($request);
        $limit = Config::integer('chatbot.knowledge.max_entries');

        DB::transaction(function () use ($data, $limit): void {
            $settings = ChatbotSettings::query()->lockForUpdate()->findOrFail(1);
            $entries = DB::table('chatbot_knowledge');

            if ($entries->count() >= $limit) {
                throw ValidationException::withMessages(['knowledge' => "You can store up to {$limit} entries. Delete an entry before adding another."]);
            }

            $entry = (int) $entries->insertGetId([...$data, 'created_at' => now(), 'updated_at' => now()]);

            if ($data['is_active'] && $settings->hasValidatedKey()) {
                DB::afterCommit(fn () => EmbedKnowledgeJob::dispatch($entry));
            }
        }, attempts: 3);

        return to_route('admin.chatbot.edit', status: 303);
    }

    public function update(Request $request, int $entry): RedirectResponse
    {
        $data = $this->validatedEntry($request);

        DB::transaction(function () use ($data, $entry): void {
            $query = DB::table('chatbot_knowledge')->where('id', $entry);
            $current = $query->select(['title', 'content', 'is_active'])
                ->selectRaw('embedding IS NULL AS needs_embedding')->lockForUpdate()->first();
            abort_if($current === null, 404);

            $changes = [...$data, 'updated_at' => now()];
            $changed = $data['is_active'] !== (bool) $current->is_active
                || $data['title'] !== $current->title || $data['content'] !== $current->content;
            $invalidate = ! $data['is_active'] || $changed;
            if ($invalidate) {
                $changes['embedding'] = null;
            }
            if ($changed) {
                $changes['revision'] = DB::raw('revision + 1');
            }

            $query->update($changes);

            if ($data['is_active'] && ($invalidate || $current->needs_embedding)) {
                DB::afterCommit(function () use ($entry): void {
                    if (ChatbotSettings::query()->useWritePdo()->findOrFail(1)->hasValidatedKey()) {
                        EmbedKnowledgeJob::dispatch($entry);
                    }
                });
            }
        }, attempts: 3);

        return to_route('admin.chatbot.edit', status: 303);
    }

    public function destroy(Request $request, int $entry): RedirectResponse
    {
        $this->requireActiveAdmin($request);

        abort_if(DB::table('chatbot_knowledge')->where('id', $entry)->delete() === 0, 404);

        return to_route('admin.chatbot.edit', status: 303);
    }

    /** @return array{title: string, content: string, is_active: bool} */
    private function validatedEntry(Request $request): array
    {
        $this->requireActiveAdmin($request);
        $request->validate([
            'title' => ['required', 'string', 'max:'.Config::integer('chatbot.knowledge.max_title_characters'), 'not_regex:/\x00/'],
            'content' => ['required', 'string', 'max:'.Config::integer('chatbot.knowledge.max_content_characters'), 'not_regex:/\x00/'],
            'is_active' => ['required', 'boolean'],
        ]);

        return [
            'title' => $request->string('title')->toString(),
            'content' => $request->string('content')->toString(),
            'is_active' => $request->boolean('is_active'),
        ];
    }

    private function requireActiveAdmin(Request $request): void
    {
        $admin = $request->user('admin');

        abort_unless($admin instanceof Admin && $admin->is_active, 403);
    }
}
