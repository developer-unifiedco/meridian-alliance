<?php

namespace App\Support;

use App\Constants\AddressType;
use Illuminate\Validation\Rule;

final class DeliveryAddressData
{
    public static function rules(string $country): array
    {
        $inQatar = $country === DeliveryCountries::QATAR;
        $local = [$inQatar ? 'required' : 'nullable', 'string', 'digits_between:1,10', 'regex:/[1-9]/'];

        return [
            'recipient_name' => ['required', 'string', 'max:150'],
            'phone' => ['bail', 'required', 'string', 'max:32', $country === 'AE'
                ? CustomerPhone::validUaeMobile()
                : 'regex:/^\+?(?=(?:\D*\d){7,15}\D*$)[\d ()-]+$/D'],
            'country_code' => ['required', 'string', Rule::in(DeliveryCountries::codes())],
            'zone_number' => $local,
            'street_number' => $local,
            'building_number' => $local,
            'address_line' => [$inQatar ? 'nullable' : 'required', 'string', 'max:200'],
            'state' => ['nullable', 'string', 'max:100'],
            'pincode' => [
                Rule::excludeIf($inQatar), 'nullable', 'string', 'max:20', 'regex:/^[a-z0-9]+(?:[ -]+[a-z0-9]+)*$/iD',
            ],
            'unit' => ['nullable', 'string', 'max:50'],
            'landmark' => ['nullable', 'string', 'max:120'],
            'city' => ['required', 'string', 'max:100'],
            'address_type' => ['required', 'string', Rule::in(AddressType::labels())],
        ];
    }

    public static function messages(): array
    {
        return [
            'phone.regex' => 'Enter a phone number with 7 to 15 digits.',
            'pincode.regex' => 'Enter a postal code with letters or numbers.',
            'zone_number.regex' => 'Enter the zone number from your national address.',
            'street_number.regex' => 'Enter the street number from your national address.',
            'building_number.regex' => 'Enter the building number from your national address.',
        ];
    }
}
