<?php

namespace App\Support;

final class OrderNumber
{
    public const string PREFIX = 'MA-';

    private const string PREVIOUS_PREFIX = 'NM-';

    public const string LEGACY_PREFIX = 'ZYL-';

    public static function isSequential(string $number): bool
    {
        return preg_match('/\A(?:'.self::PREFIX.'|'.self::PREVIOUS_PREFIX.'|'.self::LEGACY_PREFIX.')\d{5,}\z/i', $number) === 1;
    }

    public static function current(string $number): string
    {
        if (! self::isSequential($number)) {
            return $number;
        }
        $number = strtoupper($number);

        return str_starts_with($number, self::LEGACY_PREFIX)
            ? self::PREVIOUS_PREFIX.substr($number, strlen(self::LEGACY_PREFIX))
            : $number;
    }
}
