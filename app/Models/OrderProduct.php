<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** @property string|null $image_path */
#[Fillable([
    'order_id',
    'product_variant_id',
    'batch_id',
    'batch_allocations',
    'product_name',
    'variant_name',
    'sku',
    'unit_price',
    'quantity',
    'total_price',
])]
#[Hidden(['batch_allocations'])]
class OrderProduct extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'batch_allocations' => 'array',
            'unit_price' => 'decimal:3',
            'quantity' => 'integer',
            'total_price' => 'decimal:3',
        ];
    }

    /**
     * @return BelongsTo<Order, $this>
     */
    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    /**
     * @return BelongsTo<ProductVariant, $this>
     */
    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'product_variant_id');
    }

    /**
     * @return BelongsTo<Batch, $this>
     */
    public function batch(): BelongsTo
    {
        return $this->belongsTo(Batch::class);
    }
}
