<?php

namespace App\Checkout;

use App\Models\Country;

final class PaymentOptions
{
    public function __construct(private MyFatoorahGateway $gateway) {}

    /** @return list<array{value: string, label: string}> */
    public function forCountry(Country $country): array
    {
        $options = [];
        $online = $country->online_payment_enabled && $this->gateway->configured($country->code, $country->currency_code);
        if ($online) {
            $options[] = [
                'value' => 'online',
                'label' => config('services.myfatoorah.sandbox') ? 'Online payment (test)' : 'Online payment',
            ];
        }
        if ($country->cash_on_delivery_enabled) {
            $options[] = ['value' => 'cod', 'label' => 'Cash on delivery'];
        }
        if (config('commerce.demo_checkout') && ! app()->isProduction() && ! $online && ($options === [] || app()->environment('local', 'testing'))) {
            $options[] = ['value' => 'demo', 'label' => 'Test card'];
        }

        return $options;
    }
}
