<?php

namespace App\Inventory;

use App\Checkout\CheckoutReservations;
use App\Models\Batch;
use App\Models\ProductVariant;
use App\Models\Stock;
use App\Models\Warehouse;
use App\Notifications\AdminNotifications;
use App\Notifications\LowStockAlert;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use LogicException;

final class StockLevels
{
    /** @return Builder<Batch> */
    public static function sellableBatches(Warehouse $warehouse): Builder
    {
        return Batch::query()->unexpired($warehouse)->where('quantity', '>', 0);
    }

    /** @param Builder<ProductVariant> $variants */
    public static function joinAvailability(Builder $variants, ?Warehouse $warehouse, ?int $ownReservation = null): void
    {
        $sellable = ($warehouse ? self::sellableBatches($warehouse) : Batch::query()->whereRaw('1 = 0'))
            ->selectRaw('product_variant_id, SUM(quantity) AS quantity')->groupBy('product_variant_id');
        $reserved = CheckoutReservations::activeItems($warehouse?->id ?? 0, $ownReservation)
            ->selectRaw('items.product_variant_id, SUM(items.quantity) AS quantity')->groupBy('items.product_variant_id');

        $variants->leftJoinSub($sellable, 'sellable_stock', 'sellable_stock.product_variant_id', '=', 'product_variants.id')
            ->leftJoinSub($reserved, 'reserved_stock', 'reserved_stock.product_variant_id', '=', 'product_variants.id');
    }

    public const string AVAILABLE = 'COALESCE(sellable_stock.quantity, 0) - COALESCE(reserved_stock.quantity, 0)';

    public function physicalQuantity(ProductVariant $variant, Warehouse $warehouse): int
    {
        return (int) self::sellableBatches($warehouse)->where('product_variant_id', $variant->id)->sum('quantity');
    }

    /** Call while holding the variant lock. */
    public function sync(ProductVariant $variant, Warehouse $warehouse, ?int $threshold = null, ?int $beforeEdit = null): void
    {
        $quantity = $this->physicalQuantity($variant, $warehouse);
        if ($beforeEdit !== null && $quantity < $beforeEdit
            && $quantity < CheckoutReservations::reservedQuantity($variant->id, $warehouse->id)) {
            throw ValidationException::withMessages(['quantity' => 'This change would remove stock reserved for checkout in this warehouse.']);
        }

        $stock = $variant->stocks()->firstOrNew(['warehouse_id' => $warehouse->id], ['quantity' => 0, 'low_stock_threshold' => 5]);
        $wasLow = $stock->quantity <= $stock->low_stock_threshold;
        $stock->quantity = $quantity;
        $stock->low_stock_threshold = $threshold ?? $stock->low_stock_threshold;
        if ($stock->isDirty() || ! $stock->exists) {
            $stock->save();
        }

        if (! $wasLow && $quantity <= $stock->low_stock_threshold) {
            AdminNotifications::dispatch(new LowStockAlert($variant->sku, $warehouse->id, $warehouse->name, $quantity, $stock->low_stock_threshold));
        }
    }

    /** Call while holding the variant lock, after checking all lines against available stock. */
    public function sell(ProductVariant $variant, Warehouse $warehouse, int $quantity): array
    {
        $remaining = $quantity;
        $allocations = [];
        $batches = self::sellableBatches($warehouse)->where('product_variant_id', $variant->id)
            ->orderBy('expires_at')->orderBy('id')->get();

        foreach ($batches as $batch) {
            $deducted = min($remaining, $batch->quantity);
            $batch->decrement('quantity', $deducted);
            $allocations[] = [
                'warehouse_id' => $warehouse->id,
                'batch_id' => $batch->id,
                'batch_number' => $batch->batch_number,
                'quantity' => $deducted,
                'manufactured_at' => $batch->manufactured_at?->toDateString(),
                'expires_at' => $batch->expires_at->toDateString(),
            ];
            $remaining -= $deducted;
            if ($remaining === 0) {
                break;
            }
        }
        if ($remaining !== 0) {
            throw new LogicException('Stock changed during allocation.');
        }

        $this->sync($variant, $warehouse);

        return $allocations;
    }

    /** Call while holding the variant lock. Only return traced units to the original lot. */
    public function restoreSale(ProductVariant $variant, Warehouse $warehouse, ?array $allocations): void
    {
        foreach ($allocations ?? [] as $allocation) {
            $batch = $variant->batches()->where('warehouse_id', $warehouse->id)->find($allocation['batch_id']);
            if ($batch && $batch->expires_at?->toDateString() === $allocation['expires_at']
                && $batch->manufactured_at?->toDateString() === $allocation['manufactured_at']
                && $batch->batch_number === ($allocation['batch_number'] ?? $batch->batch_number)
                && $batch->expires_at !== null) {
                $batch->increment('quantity', $allocation['quantity']);
            }
        }

        $this->sync($variant, $warehouse);
    }

    public function refreshExpiredStock(): void
    {
        Warehouse::query()->eachById(function (Warehouse $warehouse): void {
            Stock::query()->where('warehouse_id', $warehouse->id)->where('quantity', '>', 0)
                ->whereHas('variant.batches', fn ($query) => $query
                    ->where('batches.warehouse_id', $warehouse->id)
                    ->where('expires_at', '<', $warehouse->stockDate())->where('quantity', '>', 0))
                ->eachById(function (Stock $stock) use ($warehouse): void {
                    DB::transaction(function () use ($stock, $warehouse): void {
                        $variant = $stock->variant()->lockForUpdate()->first();
                        if ($variant) {
                            $this->sync($variant, $warehouse);
                        }
                    }, attempts: 3);
                });
        });
    }
}
