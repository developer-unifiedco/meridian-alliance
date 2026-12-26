<?php

namespace App\Support;

use App\Models\Country;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;

final class ShoppingCountry
{
    public const string COOKIE = 'shopping_country';

    /** @param Collection<int, Country> $available */
    private function __construct(public readonly Collection $available, public readonly ?Country $current) {}

    public static function fromRequest(Request $request): self
    {
        if ($market = $request->attributes->get(self::class)) {
            return $market;
        }

        $available = Country::query()->available()->with('warehouse')->get()
            ->sortBy(fn (Country $country) => DeliveryCountries::name($country->code))->values();
        $current = $available->firstWhere('code', $request->cookie(self::COOKIE))
            ?? $available->firstWhere('code', config('commerce.default_shopping_country'))
            ?? $available->first();

        $market = new self($available, $current);
        $request->attributes->set(self::class, $market);

        return $market;
    }

    public function toArray(): array
    {
        return [
            'current' => $this->current?->shoppingOption(localized: true),
            'available' => $this->available->map(fn (Country $country) => $country->shoppingOption(localized: true))->all(),
        ];
    }
}
