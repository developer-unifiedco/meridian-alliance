<?php

namespace App\Support;

use App\Models\User;
use Closure;
use Illuminate\Validation\ValidationException;

final class CustomerPhone
{
    private const string ALREADY_REGISTERED = 'This mobile number is already registered to another account. Enter a different number.';

    public const string UAE_MOBILE_FORMAT = 'Enter a UAE mobile number such as 050 123 4567 or +971 50 123 4567.';

    private const array MOBILE_PLANS = [
        'QA' => ['callingCode' => '+974', 'mobileDigits' => 8],
        'AE' => ['callingCode' => '+971', 'mobileDigits' => 9],
        'BH' => ['callingCode' => '+973', 'mobileDigits' => 8],
        'KW' => ['callingCode' => '+965', 'mobileDigits' => 8],
        'OM' => ['callingCode' => '+968', 'mobileDigits' => 8],
        'SA' => ['callingCode' => '+966', 'mobileDigits' => 9],
        'CA' => ['callingCode' => '+1', 'mobileDigits' => 10],
        'US' => ['callingCode' => '+1', 'mobileDigits' => 10],
        'GB' => ['callingCode' => '+44', 'mobileDigits' => 10],
        'IN' => ['callingCode' => '+91', 'mobileDigits' => 10],
    ];

    public static function mobilePlan(string $country): array
    {
        return self::MOBILE_PLANS[$country] ?? ['callingCode' => null, 'mobileDigits' => null];
    }

    public static function profileNumber(string $phone, string $country): string
    {
        $number = str_replace([' ', '-', '(', ')'], '', $phone);
        $plan = self::mobilePlan($country);
        if (str_starts_with($number, '+') || $plan['callingCode'] === null) {
            return $phone;
        }

        if (strlen($number) === $plan['mobileDigits'] + 1 && $number[0] === '0') {
            $number = substr($number, 1);
        }

        return $plan['callingCode'].$number;
    }

    public static function validProfileNumber(): Closure
    {
        return static function (string $attribute, string $phone, Closure $fail): void {
            $number = str_replace([' ', '-', '(', ')'], '', $phone);
            if (! preg_match('/\A\+[1-9][0-9]{6,14}\z/', $number)) {
                $fail('Enter a mobile number with its country code and 7 to 15 digits.');

                return;
            }

            foreach (self::MOBILE_PLANS as $plan) {
                $prefix = $plan['callingCode'];
                if (! str_starts_with($number, $prefix)) {
                    continue;
                }

                if (strlen($number) - strlen($prefix) !== $plan['mobileDigits']) {
                    $fail("Enter {$plan['mobileDigits']} digits after {$prefix}.");
                }

                return;
            }
        };
    }

    public static function validUaeMobile(): Closure
    {
        return static function (string $attribute, string $phone, Closure $fail): void {
            $number = str_replace([' ', '-', '(', ')'], '', $phone);
            if (! preg_match('/\A(?:(?:\+|00)971|0)?5[0-9]{8}\z/', $number)) {
                $fail(self::UAE_MOBILE_FORMAT);
            }
        };
    }

    public static function unique(?User $owner): Closure
    {
        return static function (string $attribute, string $phone, Closure $fail) use ($owner): void {
            if (self::isRegistered($phone, $owner)) {
                $fail(self::ALREADY_REGISTERED);
            }
        };
    }

    public static function rejectIfRegistered(string $phone, ?User $owner): void
    {
        if (self::isRegistered($phone, $owner)) {
            throw ValidationException::withMessages(['phone' => self::ALREADY_REGISTERED]);
        }
    }

    private static function isRegistered(string $phone, ?User $owner): bool
    {
        $number = str_replace([' ', '-', '(', ')'], '', $phone);

        return User::query()
            ->when($owner, fn ($query) => $query->whereKeyNot($owner->getKey()))
            ->whereRaw("replace(replace(replace(replace(phone, ' ', ''), '-', ''), '(', ''), ')', '') = ?", [$number])
            ->exists();
    }
}
