<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Inventory\StockLevels;
use App\Models\Batch;
use App\Models\ProductVariant;
use App\Models\Stock;
use App\Models\Warehouse;
use App\Support\AdminWarehouse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class InventoryController extends Controller
{
    public function __construct(private readonly StockLevels $stockLevels) {}

    public function index(Request $request): Response
    {
        $search = trim((string) $request->string('search'));
        $filter = (string) $request->string('filter', 'all');
        $warehouse = AdminWarehouse::fromRequest($request)->current;

        $variantSearch = fn ($query) => $query->whereLike('sku', "%{$search}%")
            ->orWhereLike('barcode', "%{$search}%")
            ->orWhereHas('product', fn ($product) => $product->whereLike('name', "%{$search}%"));

        $stocks = Stock::query()->where('warehouse_id', $warehouse?->id)
            ->withSellableQuantity()
            ->with(['variant.product.brand'])
            ->when($search !== '', fn ($query) => $query->whereHas('variant', $variantSearch))
            ->when($filter === 'low_stock', fn ($query) => $query->lowStock())
            ->orderBy('sellable_quantity')->orderBy('id')
            ->paginate(16, ['*'], 'stocks_page')
            ->withQueryString();

        $batches = Batch::query()->where('warehouse_id', $warehouse?->id)
            ->with(['variant.product.brand'])
            ->when($search !== '', fn ($query) => $query->where(fn ($matching) => $matching
                ->whereLike('batch_number', "%{$search}%")->orWhereHas('variant', $variantSearch)))
            ->when($filter === 'expiring', fn ($query) => $query->unexpired($warehouse, months: 6)->where('quantity', '>', 0))
            ->when($filter === 'expired' && $warehouse !== null, fn ($query) => $query->where('expires_at', '<', $warehouse->stockDate()))
            ->when($filter === 'unverified', fn ($query) => $query->whereNull('expires_at'))
            ->orderByRaw('CASE WHEN expires_at IS NULL THEN 1 ELSE 0 END')
            ->orderBy('expires_at')->orderBy('id')
            ->paginate(16, ['*'], 'batches_page')
            ->withQueryString();

        return Inertia::render('admin/inventory', [
            'stocks' => $stocks,
            'batches' => $batches,
            'warehouseId' => (string) $warehouse?->id,
            'warehouseName' => $warehouse?->name,
            'today' => $warehouse?->stockDate(),
            'defaultVariant' => ProductVariant::query()->with('product:id,name')->orderBy('sku')->first(['id', 'product_id', 'sku', 'name']),
            'filters' => [
                'search' => $search,
                'filter' => $filter,
            ],
        ]);
    }

    public function updateStock(Request $request, Stock $stock): RedirectResponse
    {
        $validated = $request->validate(['low_stock_threshold' => ['required', 'integer', 'between:0,2147483647']]);

        DB::transaction(function () use ($stock, $validated): void {
            $variant = $stock->variant()->lockForUpdate()->firstOrFail();
            $this->stockLevels->sync($variant, $stock->warehouse, threshold: (int) $validated['low_stock_threshold']);
        }, attempts: 3);

        return back()->with('success', 'Stock threshold updated.');
    }

    public function storeBatch(Request $request): RedirectResponse
    {
        $ids = $request->validate([
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
            'product_variant_id' => ['required', 'integer', 'exists:product_variants,id'],
        ]);

        DB::transaction(function () use ($request, $ids): void {
            $variant = ProductVariant::query()->lockForUpdate()->findOrFail($ids['product_variant_id']);
            $warehouse = Warehouse::query()->findOrFail($ids['warehouse_id']);
            $data = $this->validateBatch($request, $variant->id, $warehouse->id);

            $variant->batches()->create([...$data, 'warehouse_id' => $warehouse->id]);
            $this->stockLevels->sync($variant, $warehouse);
        }, attempts: 3);

        return back()->with('success', 'Batch added.');
    }

    public function updateBatch(Request $request, Batch $batch): RedirectResponse
    {
        DB::transaction(function () use ($request, $batch): void {
            $variant = $batch->variant()->lockForUpdate()->firstOrFail();
            $batch = $variant->batches()->findOrFail($batch->id);
            $data = $this->validateBatch($request, $variant->id, $batch->warehouse_id, $batch);
            $before = $this->stockLevels->physicalQuantity($variant, $batch->warehouse);
            $batch->update($data);
            $this->stockLevels->sync($variant, $batch->warehouse, beforeEdit: $before);
        }, attempts: 3);

        return back()->with('success', 'Batch updated.');
    }

    public function destroyBatch(Batch $batch): RedirectResponse
    {
        DB::transaction(function () use ($batch): void {
            $variant = $batch->variant()->lockForUpdate()->firstOrFail();
            $batch = $variant->batches()->findOrFail($batch->id);
            $warehouse = $batch->warehouse;
            $before = $this->stockLevels->physicalQuantity($variant, $warehouse);
            $batch->delete();
            $this->stockLevels->sync($variant, $warehouse, beforeEdit: $before);
        }, attempts: 3);

        return back()->with('success', 'Batch removed.');
    }

    private function validateBatch(Request $request, int $variantId, int $warehouseId, ?Batch $batch = null): array
    {
        $unique = Rule::unique('batches', 'batch_number')->where(fn ($query) => $query
            ->where('product_variant_id', $variantId)->where('warehouse_id', $warehouseId));

        return $request->validate([
            'batch_number' => ['required', 'string', 'max:100', $batch ? $unique->ignore($batch) : $unique],
            'quantity' => ['required', 'integer', 'between:'.($batch ? '0' : '1').',2147483647'],
            'manufactured_at' => ['nullable', 'date_format:Y-m-d'],
            'expires_at' => ['required', 'date_format:Y-m-d', 'after_or_equal:manufactured_at'],
        ]);
    }
}
