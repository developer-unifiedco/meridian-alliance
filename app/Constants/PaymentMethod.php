<?php

namespace App\Constants;

final class PaymentMethod
{
    public const int UPI = 1;

    public const int CASH = 2;

    public const int COD = 3;

    public const int NET_BANKING = 4;

    public const int WIRE_TRANSFER = 5;

    public const int TEST_CARD = 6;

    public const int ONLINE = 7;

    public const int COMPLIMENTARY = 8;

    /** @return array<int, string> */
    public static function labels(): array
    {
        return [
            self::UPI => 'UPI',
            self::CASH => 'Cash',
            self::COD => 'Cash on delivery',
            self::NET_BANKING => 'Net banking',
            self::WIRE_TRANSFER => 'Wire transfer',
            self::TEST_CARD => 'Test card',
            self::ONLINE => 'Online payment',
            self::COMPLIMENTARY => 'No payment required',
        ];
    }

    public static function label(?int $method): ?string
    {
        return $method === null ? null : (self::labels()[$method] ?? null);
    }
}
