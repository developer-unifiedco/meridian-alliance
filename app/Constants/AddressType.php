<?php

namespace App\Constants;

final class AddressType
{
    public const int HOME = 1;

    public const int OFFICE = 2;

    public const int OTHER = 3;

    /**
     * @return array<int, string>
     */
    public static function labels(): array
    {
        return [
            self::HOME => 'Home',
            self::OFFICE => 'Office',
            self::OTHER => 'Others',
        ];
    }

    public static function label(int $type): string
    {
        return self::labels()[$type] ?? 'Home';
    }
}
