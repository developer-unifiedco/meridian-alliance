<?php

namespace App\Models;

use App\Support\DeliveryCountries;
use App\Support\StorefrontLocale;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable([
    'code', 'name_ar', 'currency_code', 'is_active', 'delivery_enabled', 'delivery_fee',
    'free_delivery_threshold', 'delivery_min_days', 'delivery_max_days',
    'online_payment_enabled', 'cash_on_delivery_enabled',
])]
class Country extends Model
{
    protected $primaryKey = 'code';

    protected $keyType = 'string';

    public $incrementing = false;

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'delivery_enabled' => 'boolean',
            'online_payment_enabled' => 'boolean',
            'cash_on_delivery_enabled' => 'boolean',
            'delivery_fee' => 'decimal:2',
            'free_delivery_threshold' => 'decimal:2',
            'delivery_min_days' => 'integer',
            'delivery_max_days' => 'integer',
        ];
    }

    /** @param Builder<Country> $query */
    #[Scope]
    protected function available(Builder $query): void
    {
        $query->where('is_active', true)->whereHas('warehouse');
    }

    /** @return HasOne<Warehouse, $this> */
    public function warehouse(): HasOne
    {
        return $this->hasOne(Warehouse::class, 'country_code');
    }

    /** @return HasMany<VariantMarketPrice, $this> */
    public function variantPrices(): HasMany
    {
        return $this->hasMany(VariantMarketPrice::class, 'country_code');
    }

    /** @return HasMany<DeliveryArea, $this> */
    public function deliveryAreas(): HasMany
    {
        return $this->hasMany(DeliveryArea::class, 'country_code');
    }

    /** @return HasMany<DiscountCode, $this> */
    public function discountCodes(): HasMany
    {
        return $this->hasMany(DiscountCode::class, 'country_code');
    }

    public function canDeliver(): bool
    {
        return $this->is_active && $this->delivery_enabled
            && ($this->delivery_fee !== null || $this->deliveryAreas->isNotEmpty());
    }

    /** @return array{code: string, name: string, currency: string} */
    public function shoppingOption(bool $localized = false): array
    {
        return [
            'code' => $this->code,
            'name' => $localized
                ? StorefrontLocale::text($this, 'name', DeliveryCountries::name($this->code, StorefrontLocale::language()))
                : DeliveryCountries::name($this->code),
            'currency' => $this->currency_code,
        ];
    }
}
