<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'warehouse_id',
    'product_variant_id',
    'batch_number',
    'quantity',
    'manufactured_at',
    'expires_at',
])]
class Batch extends Model
{
    /** @param Builder<Batch> $query */
    #[Scope]
    protected function unexpired(Builder $query, ?Warehouse $warehouse = null, ?int $months = null): void
    {
        $dates = $warehouse === null ? Warehouse::query()->get(['id', 'timezone']) : collect([$warehouse]);

        $query->where(function (Builder $lots) use ($dates, $months) {
            foreach ($dates->groupBy('timezone') as $timezone => $warehouses) {
                $today = today((string) $timezone);
                $lots->orWhere(function (Builder $lot) use ($warehouses, $today, $months) {
                    $lot->whereIn('batches.warehouse_id', $warehouses->pluck('id'))
                        ->where('batches.expires_at', '>=', $today->toDateString());
                    if ($months !== null) {
                        $lot->where('batches.expires_at', '<=', $today->addMonthsNoOverflow($months)->toDateString());
                    }
                });
            }
            if ($dates->isEmpty()) {
                $lots->whereRaw('1 = 0');
            }
        });
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'manufactured_at' => 'date',
            'expires_at' => 'date',
        ];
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

    /**
     * @return HasMany<OrderProduct, $this>
     */
    public function orderProducts(): HasMany
    {
        return $this->hasMany(OrderProduct::class);
    }
}
