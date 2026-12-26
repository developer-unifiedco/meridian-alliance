<?php

namespace App\Support;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

final class StorefrontContent
{
    public static function sources(): Collection
    {
        return collect(json_decode(
            file_get_contents(resource_path('commerce/data/storefront-copy.json')),
            true,
            flags: JSON_THROW_ON_ERROR,
        ))->mapWithKeys(fn (array $entry) => [hash('sha256', $entry['source']) => $entry]);
    }

    public static function starterArabic(): array
    {
        return json_decode(file_get_contents(resource_path('commerce/data/storefront-arabic.json')), true, flags: JSON_THROW_ON_ERROR);
    }

    public static function saved(): Collection
    {
        return Schema::hasTable('storefront_copy') ? DB::table('storefront_copy')->get()->keyBy('key') : collect();
    }

    /** @return array<string, string> */
    public static function dictionary(string $language): array
    {
        $saved = self::saved();
        $starter = $language === 'ar' ? self::starterArabic() : [];

        return self::sources()->mapWithKeys(function (array $entry, string $key) use ($saved, $starter, $language) {
            $source = $entry['source'];
            $row = $saved->get($key);
            $english = $row?->english ?: $source;
            $value = $language === 'ar'
                ? ($row ? ($row->arabic ?: $english) : ($starter[$source] ?? $english))
                : $english;

            return $value === $source ? [] : [$source => $value];
        })->all();
    }
}
