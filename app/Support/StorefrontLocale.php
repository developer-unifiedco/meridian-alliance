<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Model;

final class StorefrontLocale
{
    public const string COOKIE = 'meridian_storefront_language';

    public static function language(): string
    {
        if (request()->routeIs('admin.page-preview-data', 'storefront.shop') && in_array(request()->query('lang'), ['en', 'ar'], true)) {
            return request()->query('lang');
        }

        return request()->cookie(self::COOKIE) === 'ar' ? 'ar' : 'en';
    }

    public static function text(?Model $record, string $field, ?string $fallback = null): ?string
    {
        if ($record === null) {
            return $fallback;
        }

        $arabic = $record->getAttributes()[$field.'_ar'] ?? null;
        if (self::language() === 'ar' && is_string($arabic) && trim($arabic) !== '') {
            return $arabic;
        }

        return $record->getAttributes()[$field] ?? $fallback;
    }
}
