<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['country_code', 'regular_price', 'offer_price', 'offer_starts_at', 'offer_ends_at'])]
class VariantMarketPrice extends Model
{
    public $timestamps = false;

    protected function casts(): array
    {
        return ['regular_price' => 'decimal:3', 'offer_price' => 'decimal:3',
            'offer_starts_at' => 'immutable_datetime', 'offer_ends_at' => 'immutable_datetime'];
    }

    public function effectivePrice(): string
    {
        return $this->activeOfferPrice() ?? $this->regular_price;
    }

    public function activeOfferPrice(): ?string
    {
        $now = now();

        return ($this->offer_starts_at && $this->offer_starts_at > $now)
            || ($this->offer_ends_at && $this->offer_ends_at <= $now) ? null : $this->offer_price;
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'product_variant_id');
    }

    /** @return BelongsTo<Country, $this> */
    public function country(): BelongsTo
    {
        return $this->belongsTo(Country::class, 'country_code');
    }
}
