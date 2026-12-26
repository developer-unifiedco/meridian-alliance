<?php

namespace App\Support;

use App\Models\Country;
use App\Models\User;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;

final class CustomerProfile
{
    public static function countries(): array
    {
        return Country::query()->where('is_active', true)->orderBy('code')->pluck('code')
            ->map(fn (string $code) => [
                'value' => $code,
                'label' => DeliveryCountries::name($code),
                ...CustomerPhone::mobilePlan($code),
            ])->all();
    }

    public static function rules(User $owner): array
    {
        return [
            'phone' => ['bail', 'required', 'string', 'max:32', CustomerPhone::validProfileNumber(), CustomerPhone::unique($owner)],
            'profile_country' => ['required', 'string', Rule::exists('countries', 'code')->where('is_active', true)],
        ];
    }

    public static function details(User $customer, array $data): array
    {
        return [
            'phone' => $data['phone'],
            'profile_country' => $data['profile_country'],
            'profile_consented_at' => $customer->profile_consented_at ?? now(),
        ];
    }

    public static function applyMarketingChoice(User $customer, bool $optedIn): void
    {
        if ($optedIn && ! self::subscribed($customer)) {
            $customer->forceFill(['marketing_opted_in_at' => now(), 'marketing_opted_out_at' => null]);
        } elseif (! $optedIn && self::subscribed($customer)) {
            $customer->forceFill(['marketing_opted_out_at' => now()]);
        }
    }

    public static function subscribed(User $customer): bool
    {
        return $customer->marketing_opted_in_at !== null && $customer->marketing_opted_out_at === null;
    }

    public static function unsubscribeUrl(User $customer): string
    {
        return URL::signedRoute('marketing.unsubscribe', ['customer' => $customer->id]);
    }
}
