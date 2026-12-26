<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['warehouse_id', 'product_variant_id', 'quantity', 'low_stock_threshold'])]
class Stock extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'low_stock_threshold' => 'integer',
        ];
    }

    /** @return Builder<Batch> */
    private static function sellableQuantity(): Builder
    {
        return Batch::query()->unexpired()
            ->whereColumn('batches.warehouse_id', 'stocks.warehouse_id')
            ->whereColumn('batches.product_variant_id', 'stocks.product_variant_id')
            ->selectRaw('COALESCE(SUM(batches.quantity), 0)');
    }

    /** @param Builder<Stock> $query */
    #[Scope]
    protected function withSellableQuantity(Builder $query): void
    {
        $query->addSelect(['sellable_quantity' => self::sellableQuantity()])->withCasts(['sellable_quantity' => 'integer']);
    }

    /** @param Builder<Stock> $query */
    #[Scope]
    protected function lowStock(Builder $query): void
    {
        $query->where('stocks.low_stock_threshold', '>=', self::sellableQuantity());
    }

    /** @return BelongsTo<Warehouse, $this> */
    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    /**
     * @return BelongsTo<ProductVariant, $this>
     */
    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'product_variant_id');
    }
}
