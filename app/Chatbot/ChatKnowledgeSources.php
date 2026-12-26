<?php

namespace App\Chatbot;

use Illuminate\Support\Facades\DB;

/**
 * @phpstan-import-type Entry from SearchStoreInfo
 *
 * @phpstan-type Source array{id: int, version: string}
 */
final class ChatKnowledgeSources
{
    /** @var array<string, Source> */
    private array $sources = [];

    /** @param list<Source> $sources */
    public function remember(array $sources): void
    {
        foreach ($sources as $source) {
            $this->sources[$source['id'].':'.$source['version']] = $source;
        }
    }

    /** @param list<Entry> $entries */
    public function rememberEntries(array $entries): void
    {
        $this->remember(array_map(static fn (array $entry): array => [
            'id' => $entry['id'],
            'version' => self::version($entry['revision'], $entry['title'], $entry['content']),
        ], $entries));
    }

    /** @return list<Source> */
    public function all(): array
    {
        return array_values($this->sources);
    }

    /** @return list<Source>|null */
    public static function decode(mixed $json): ?array
    {
        $sources = is_string($json) ? json_decode($json, true) : null;
        if (! is_array($sources) || ! array_is_list($sources)) {
            return null;
        }

        foreach ($sources as $source) {
            if (! is_array($source) || ! is_int($source['id'] ?? null) || $source['id'] < 1
                || ! is_string($source['version'] ?? null) || strlen($source['version']) !== 64) {
                return null;
            }
        }

        return $sources;
    }

    /**
     * @param  list<Source>  $sources
     * @return array<int, string>
     */
    public static function currentVersions(array $sources, bool $lock = false): array
    {
        if ($sources === []) {
            return [];
        }

        $query = DB::table('chatbot_knowledge')->useWritePdo()
            ->whereIn('id', array_unique(array_column($sources, 'id')))
            ->where('is_active', true)->whereNotNull('embedding')->orderBy('id');

        if ($lock) {
            $query->sharedLock();
        }

        $versions = [];
        foreach ($query->get(['id', 'revision', 'title', 'content']) as $entry) {
            $versions[(int) $entry->id] = self::version((int) $entry->revision, (string) $entry->title, (string) $entry->content);
        }

        return $versions;
    }

    /**
     * @param  list<Source>  $sources
     * @param  array<int, string>  $versions
     */
    public static function matches(array $sources, array $versions): bool
    {
        foreach ($sources as $source) {
            if (($versions[$source['id']] ?? null) !== $source['version']) {
                return false;
            }
        }

        return true;
    }

    private static function version(int $revision, string $title, string $content): string
    {
        return hash('sha256', json_encode([$revision, $title, $content], JSON_THROW_ON_ERROR));
    }
}
