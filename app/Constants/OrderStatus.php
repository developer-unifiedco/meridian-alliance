<?php

namespace App\Constants;

final class OrderStatus
{
    public const int PENDING = 1;

    public const int CONFIRMED = 2;

    public const int PROCESSING = 3;

    public const int SHIPPED = 4;

    public const int DELIVERED = 5;

    public const int CANCELLED = 6;

    public const int AWAITING_REVIEW = 7;

    public const int REJECTED = 8;

    public const int AWAITING_PAYMENT = 9;

    public const int DELIVERY_FAILED = 10;

    public const array REVIEW_STATUSES = [self::AWAITING_REVIEW, self::PENDING];

    public const array PENDING_SHIPMENT_STATUSES = [self::CONFIRMED, self::PROCESSING];

    /**
     * @return array<int, string>
     */
    public static function labels(): array
    {
        return [
            self::AWAITING_REVIEW => 'Awaiting review',
            self::CONFIRMED => 'Pending shipment',
            self::SHIPPED => 'Dispatched',
            self::REJECTED => 'Rejected',
            self::PENDING => 'Pending',
            self::AWAITING_PAYMENT => 'Awaiting payment',
            self::PROCESSING => 'Processing',
            self::DELIVERED => 'Completed',
            self::DELIVERY_FAILED => 'Delivery unsuccessful',
            self::CANCELLED => 'Cancelled',
        ];
    }

    public static function label(int $status): string
    {
        return self::labels()[$status] ?? 'Pending';
    }

    public static function needsReview(int $status): bool
    {
        return in_array($status, self::REVIEW_STATUSES, true);
    }

    public static function awaitsShipment(int $status): bool
    {
        return in_array($status, self::PENDING_SHIPMENT_STATUSES, true);
    }
}
