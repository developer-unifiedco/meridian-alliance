<?php

namespace App\Support;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

final class StorefrontPages
{
    public const PAGES = ['home', 'navigation', 'shop'];

    public static function catalogue(): array
    {
        return json_decode(file_get_contents(resource_path('commerce/data/page-layout.json')), true, flags: JSON_THROW_ON_ERROR);
    }

    public static function defaults(string $page): array
    {
        $catalogue = self::catalogue();

        return $page === 'home' ? [
            'sections' => array_map(fn (array $section) => self::defaultSection($section), $catalogue['sections']),
            'fixed' => array_map(fn (array $section) => self::defaultSection($section), $catalogue['fixedSections']),
        ] : $catalogue[$page];
    }

    public static function content(?Collection $rows = null): array
    {
        $rows ??= Schema::hasTable('storefront_pages') ? DB::table('storefront_pages')->get()->keyBy('page') : collect();

        return collect(self::PAGES)->mapWithKeys(function (string $page) use ($rows) {
            $row = $rows->get($page);
            $settings = $row ? json_decode($row->settings, true, flags: JSON_THROW_ON_ERROR) : self::defaults($page);

            return [$page => ['revision' => $row?->revision ?? 0, 'settings' => $settings]];
        })->all();
    }

    public static function copyFields(): Collection
    {
        $saved = StorefrontContent::saved();
        $arabic = StorefrontContent::starterArabic();

        return StorefrontContent::sources()->filter(fn (array $entry) => ! empty($entry['sections']))
            ->map(function (array $entry, string $key) use ($saved, $arabic) {
                $row = $saved->get($key);
                $source = $entry['source'];

                return [
                    'key' => $key,
                    ...$entry,
                    'english' => $row?->english ?? $source,
                    'arabic' => $row ? ($row->arabic ?? '') : ($arabic[$source] ?? ''),
                ];
            })->values();
    }

    public static function storeData(string $language, ?Collection $pages = null): array
    {
        $settings = array_map(fn (array $page) => $page['settings'], self::content($pages));
        $sectionCopy = [];
        $sources = StorefrontContent::sources();

        $scopes = [
            ...$settings['home']['sections'],
            ...$settings['home']['fixed'],
            ['id' => 'navigation', 'copy' => $settings['navigation']['copy']],
            ['id' => 'shop', 'copy' => $settings['shop']['copy']],
        ];
        foreach ($scopes as $section) {
            foreach ($section['copy'] as $key => $translation) {
                if (! $source = $sources->get($key)['source'] ?? null) {
                    continue;
                }
                $value = $language === 'ar' ? ($translation['ar'] ?: $translation['en']) : $translation['en'];
                $sectionCopy[$section['id']][$source] = $value ?: $source;
            }
        }

        return [
            'pages' => $settings,
            'defaultNavigationLinks' => self::catalogue()['defaultLinks'],
            'sectionCopy' => (object) $sectionCopy,
        ];
    }

    private static function defaultSection(array $section): array
    {
        return [
            'id' => $section['id'], 'type' => $section['type'], 'visible' => true,
            'title' => $section['title'] ?? '', 'titleAr' => $section['titleAr'] ?? '',
            'productIds' => null, 'copy' => (object) [],
        ];
    }
}
