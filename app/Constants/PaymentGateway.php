<?php

namespace App\Constants;

final class PaymentGateway
{
    public const int COD = 1;

    public const int KNET = 2;

    public const int MYFATOORAH = 3;

    public const int DEMO = 4;

    public const int MANUAL = 5;

    public const int STRIPE = 6;

    /**
     * @return array<int, string>
     */
    public static function labels(): array
    {
        return [
            self::COD => 'Cash on Delivery',
            self::KNET => 'KNET',
            self::MYFATOORAH => 'MyFatoorah',
            self::DEMO => 'Demo checkout',
            self::MANUAL => 'Manual payment',
            self::STRIPE => 'Stripe',
        ];
    }

    public static function label(int $gateway): string
    {
        return self::labels()[$gateway] ?? 'Cash on Delivery';
    }
}
