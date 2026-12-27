<?php

namespace App\Checkout;

use App\Constants\PaymentGateway;
use App\Models\Country;

final class PaymentOptions
{
    public function __construct(private StripeGateway $stripe, private MyFatoorahGateway $myFatoorah) {}

    public function onlineGateway(Country $country): ?int
    {
        return match (true) {
            $this->stripe->configured($country->code, $country->currency_code) => PaymentGateway::STRIPE,
            $this->myFatoorah->configured($country->code, $country->currency_code) => PaymentGateway::MYFATOORAH,
            default => null,
        };
    }

    public function onlineSandbox(int $gateway): bool
    {
        return $gateway === PaymentGateway::STRIPE ? ! $this->stripe->live() : (bool) config('services.myfatoorah.sandbox');
    }

    /** @return list<array{value: string, label: string}> */
    public function forCountry(Country $country): array
    {
        $options = [];
        if ($country->online_payment_enabled && ($gateway = $this->onlineGateway($country)) !== null) {
            $options[] = [
                'value' => $gateway === PaymentGateway::STRIPE ? 'stripe' : 'online',
                'label' => $this->onlineSandbox($gateway) ? 'Online payment (test)' : 'Online payment',
            ];
        }
        if ($country->cash_on_delivery_enabled) {
            $options[] = ['value' => 'cod', 'label' => 'Cash on delivery'];
        }

        return $options;
    }
}
