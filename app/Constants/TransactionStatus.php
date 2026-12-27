<?php

namespace App\Constants;

final class TransactionStatus
{
    public const int PENDING = 1;

    public const int PAID = 2;

    public const int FAILED = 3;

    public const int REFUNDED = 4;

    public const int TEST_PAID = 5;

    public const int REFUND_PENDING = 6;

    public const int TEST_REFUNDED = 7;

    public const int REFUND_FAILED = 8;

    /**
     * @return array<int, string>
     */
    public static function labels(): array
    {
        return [
            self::PENDING => 'Pending',
            self::PAID => 'Paid',
            self::FAILED => 'Failed',
            self::REFUNDED => 'Refunded',
            self::TEST_PAID => 'Test payment successful',
            self::REFUND_PENDING => 'Refund pending',
            self::TEST_REFUNDED => 'Test refund completed',
            self::REFUND_FAILED => 'Refund needs attention',
        ];
    }

    public static function label(int $status): string
    {
        return self::labels()[$status] ?? 'Pending';
    }
}
