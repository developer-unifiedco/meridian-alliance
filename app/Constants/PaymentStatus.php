<?php

namespace App\Constants;

final class PaymentStatus
{
    public const int UNPAID = 1;

    public const int PAID = 2;

    public const int FAILED = 3;

    public const int REFUNDED = 4;

    public const int TEST_PAID = 5;

    public const int PENDING = 6;

    public const int TEST_REFUNDED = 7;

    public const int PARTIALLY_REFUNDED = 8;

    public const int TEST_PARTIALLY_REFUNDED = 9;

    /**
     * @return array<int, string>
     */
    public static function labels(): array
    {
        return [
            self::UNPAID => 'Unpaid',
            self::PENDING => 'Awaiting payment',
            self::PAID => 'Paid',
            self::FAILED => 'Failed',
            self::REFUNDED => 'Refunded',
            self::TEST_PAID => 'Test payment successful',
            self::TEST_REFUNDED => 'Test refund completed',
            self::PARTIALLY_REFUNDED => 'Partially refunded',
            self::TEST_PARTIALLY_REFUNDED => 'Partial test refund completed',
        ];
    }

    public static function label(int $status): string
    {
        return self::labels()[$status] ?? 'Unpaid';
    }
}
