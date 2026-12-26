<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/** @property int|numeric-string|null $available_quantity */
#[Fillable([
    'product_id',
    'sku',
    'barcode',
    'retail_unit',
    'units_per_pack',
    'unit_weight_grams',
    'net_weight_grams',
    'carton_size',
    'wholesale_enabled',
    'name',
    'name_ar',
    'price',
    'compare_at_price',
    'is_default',
    'is_active',
    'sort_order',
])]
class ProductVariant extends Model
{
    public const string PRICE_CAST = 'decimal:3';

    public const string SKU_PATTERN = '/\AMA-[A-Z0-9]+(?:-[A-Z0-9]+)*\z/';

    public const string PIECE = 'piece';

    public const string PACK = 'pack';

    public const array PACKAGING_FIELDS = ['barcode', 'retail_unit', 'units_per_pack', 'unit_weight_grams', 'net_weight_grams', 'carton_size', 'wholesale_enabled'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'price' => self::PRICE_CAST,
            'compare_at_price' => self::PRICE_CAST,
            'units_per_pack' => 'integer',
            'unit_weight_grams' => 'integer',
            'net_weight_grams' => 'integer',
            'carton_size' => 'integer',
            'wholesale_enabled' => 'boolean',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /** @return HasMany<VariantMarketPrice, $this> */
    public function marketPrices(): HasMany
    {
        return $this->hasMany(VariantMarketPrice::class);
    }

    /** @param Builder<ProductVariant> $query */
    #[Scope]
    protected function pricedIn(Builder $query, ?string $countryCode): void
    {
        $query->where('product_variants.is_active', true)
            ->whereHas('marketPrices', fn ($prices) => $prices->where('country_code', $countryCode));
    }

    /** @param Builder<ProductVariant> $query */
    #[Scope]
    protected function loadMarketPrice(Builder $query, ?string $countryCode): void
    {
        $query->with(['marketPrices' => fn ($prices) => $prices->where('country_code', $countryCode)->with('country')]);
    }

    /** @return array{price: float, compareAt: ?float, currency: ?string} */
    public function cataloguePrice(): array
    {
        $price = $this->relationLoaded('marketPrices') ? $this->marketPrices->first() : null;

        return [
            'price' => (float) ($price?->effectivePrice() ?? $this->price),
            'compareAt' => $price
                ? ($price->activeOfferPrice() === null ? null : (float) $price->regular_price)
                : ($this->compare_at_price === null ? null : (float) $this->compare_at_price),
            'currency' => $price?->country?->currency_code,
        ];
    }

    /**
     * @return HasMany<ProductAttachment, $this>
     */
    public function attachments(): HasMany
    {
        return $this->hasMany(ProductAttachment::class);
    }

    /**
     * @return HasMany<Batch, $this>
     */
    public function batches(): HasMany
    {
        return $this->hasMany(Batch::class);
    }

    /**
     * @return HasOne<Batch, $this>
     */
    public function defaultStockBatch(): HasOne
    {
        return $this->batches()->one()->unexpired()->orderBy('expires_at')->orderBy('id');
    }

    /**
     * @return HasOne<Stock, $this>
     */
    public function stock(): HasOne
    {
        return $this->hasOne(Stock::class);
    }

    /** @return HasMany<Stock, $this> */
    public function stocks(): HasMany
    {
        return $this->hasMany(Stock::class);
    }

    /**
     * @return HasMany<CartProduct, $this>
     */
    public function cartProducts(): HasMany
    {
        return $this->hasMany(CartProduct::class);
    }

    /**
     * @return HasMany<Wishlist, $this>
     */
    public function wishlists(): HasMany
    {
        return $this->hasMany(Wishlist::class);
    }

    /**
     * @return HasMany<OrderProduct, $this>
     */
    public function orderProducts(): HasMany
    {
        return $this->hasMany(OrderProduct::class);
    }
}
