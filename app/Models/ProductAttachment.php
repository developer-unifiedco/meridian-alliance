<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'product_id',
    'product_variant_id',
    'path',
    'alt_text',
    'is_primary',
    'sort_order',
])]
class ProductAttachment extends Model
{
    public function scopeForProductImageMode(Builder $query): Builder
    {
        return $query->where(fn ($photos) => $photos
            ->whereNull('product_attachments.product_variant_id')
            ->orWhereHas('product', fn ($product) => $product
                ->where(fn ($mode) => $mode->whereNull('image_mode')->orWhere('image_mode', Product::IMAGES_BY_VARIANT))));
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_primary' => 'boolean',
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

    /**
     * @return BelongsTo<ProductVariant, $this>
     */
    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'product_variant_id');
    }
}
