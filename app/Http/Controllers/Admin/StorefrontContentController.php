<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\StorefrontContent;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class StorefrontContentController extends Controller
{
    private const PER_PAGE = 16;

    public function edit(Request $request): Response
    {
        $sources = StorefrontContent::sources();
        $groups = $sources->pluck('group')->unique()->values();
        $filters = $request->validate([
            'group' => ['nullable', Rule::in($groups->all())],
            'search' => ['nullable', 'string', 'max:160'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);
        $saved = StorefrontContent::saved();
        $starter = StorefrontContent::starterArabic();
        $query = (string) ($filters['search'] ?? '');
        $group = (string) ($filters['group'] ?? '');
        $page = (int) ($filters['page'] ?? 1);
        $entries = $sources
            ->when($group !== '', fn ($items) => $items->where('group', $group))
            ->map(function (array $entry, string $key) use ($saved, $starter) {
                $record = $saved->get($key);

                return [
                    ...$entry,
                    'key' => $key,
                    'english' => $record?->english ?: $entry['source'],
                    'arabic' => $record ? ($record->arabic ?? '') : ($starter[$entry['source']] ?? ''),
                ];
            })
            ->when($query !== '', fn ($items) => $items->filter(fn (array $entry) =>
                collect([$entry['source'], $entry['english'], $entry['arabic']])
                    ->contains(fn (string $text) => mb_stripos($text, $query) !== false)))
            ->values();

        return Inertia::render('admin/storefront-content', [
            'groups' => $groups,
            'filters' => ['group' => $group, 'search' => $query],
            'entries' => (new LengthAwarePaginator(
                $entries->forPage($page, self::PER_PAGE)->values(),
                $entries->count(),
                self::PER_PAGE,
                $page,
                ['path' => $request->url()],
            ))->withQueryString(),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        abort_unless(Schema::hasTable('storefront_copy'), 503);
        $sources = StorefrontContent::sources();
        $validated = $request->validate([
            'entries' => ['required', 'array', 'list', 'max:'.self::PER_PAGE],
            'entries.*.key' => ['required', 'string', 'distinct', Rule::in($sources->keys()->all())],
            'entries.*.english' => ['nullable', 'string', 'max:2000'],
            'entries.*.arabic' => ['nullable', 'string', 'max:2000'],
        ]);
        $now = now();
        $rows = array_map(fn (array $row) => [
            'key' => $row['key'],
            'english' => $row['english'] ?? null,
            'arabic' => $row['arabic'] ?? null,
            'created_at' => $now,
            'updated_at' => $now,
        ], $validated['entries']);

        DB::table('storefront_copy')->upsert($rows, ['key'], ['english', 'arabic', 'updated_at']);

        return back()->with('success', 'Storefront text saved.');
    }
}
