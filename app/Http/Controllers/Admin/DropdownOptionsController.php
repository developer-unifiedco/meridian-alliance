<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Batch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\WholesaleProduct;
use App\Support\AdminWarehouse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DropdownOptionsController extends Controller
{
    public function __invoke(Request $request, string $type): JsonResponse
    {
        $request->validate([
            'q' => ['nullable', 'string', 'max:200'],
            'page' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
            'exclude' => ['sometimes', 'integer', 'min:1'],
            'product' => ['sometimes', 'integer', 'min:1'],
            'warehouse' => [$type === 'batches' ? 'required' : 'sometimes', 'integer', 'exists:warehouses,id'],
            'variant' => [$type === 'batches' ? 'required' : 'sometimes', 'integer', 'min:1'],
        ]);
        $search = trim($request->string('q')->toString());
        $like = "%{$search}%";
        $productId = $request->integer('product');
        $offerMarket = $type === 'offer-variants' ? AdminWarehouse::fromRequest($request)->market() : null;

        [$query, $label] = match ($type) {
            'brands' => [
                Brand::query()->when($search !== '', fn ($q) => $q->whereLike('name', $like))->orderBy('name'),
                fn (Brand $brand) => $brand->name,
            ],
            'categories', 'parent-categories' => [
                Category::query()->with('parent:id,name')
                    ->when($type === 'parent-categories', fn ($q) => $q->whereNull('parent_id')->orderBy('sort_order'))
                    ->when($request->integer('exclude'), fn ($q, $id) => $q->where('id', '!=', $id))
                    ->when($search !== '', fn ($q) => $q->where(fn (Builder $q) => $q->whereLike('name', $like)
                        ->orWhereHas('parent', fn ($q) => $q->whereLike('name', $like))))
                    ->orderBy('name'),
                fn (Category $category) => $category->parent ? "{$category->parent->name} → {$category->name}" : $category->name,
            ],
            'products' => [
                Product::query()->with('brand:id,name')->where('is_active', true)
                    ->when($search !== '', fn ($q) => $q->where(fn (Builder $q) => $q->whereLike('name', $like)
                        ->orWhereHas('brand', fn ($q) => $q->whereLike('name', $like))))
                    ->orderBy('name'),
                fn (Product $product) => $product->brand ? "{$product->name} · {$product->brand->name}" : $product->name,
            ],
            'wholesale-products' => [
                WholesaleProduct::query()->where('is_active', true)
                    ->whereHas('variants', fn ($q) => $q->where('is_active', true))
                    ->when($search !== '', fn ($q) => $q->where(fn (Builder $q) => $q->whereLike('name', $like)
                        ->orWhereHas('variants', fn ($variants) => $variants->where('is_active', true)->whereLike('sku', $like))
                        ->orWhereLike('brand', $like)))
                    ->orderBy('name'),
                fn (WholesaleProduct $product) => filled($product->brand) ? "{$product->name} · {$product->brand}" : $product->name,
            ],
            'variants', 'offer-variants' => [
                ProductVariant::query()
                    ->when($offerMarket, fn ($q, $country) => $q->pricedIn($country->code))
                    ->when($productId, fn ($q) => $q->where('product_id', $productId)->orderByDesc('is_default')->orderBy('sort_order'),
                        fn ($q) => $q->with('product:id,name')->orderBy('sku'))
                    ->when($search !== '', fn ($q) => $q->where(fn (Builder $q) => $q->whereLike('sku', $like)->orWhereLike('barcode', $like)->orWhereLike('name', $like)
                        ->orWhereHas('product', fn ($q) => $q->whereLike('name', $like)))),
                fn (ProductVariant $variant) => $productId
                    ? "{$variant->name} ({$variant->sku})"
                    : "{$variant->sku} — {$variant->product->name} ({$variant->name})",
            ],
            'batches' => [
                Batch::query()->where('warehouse_id', $request->integer('warehouse'))->where('product_variant_id', $request->integer('variant'))->unexpired()
                    ->when($search !== '', fn ($q) => $q->whereLike('batch_number', $like))
                    ->orderBy('expires_at')->orderByDesc('id'),
                fn (Batch $batch) => "{$batch->batch_number} · Exp: ".($batch->expires_at?->toDateString() ?? '—')." · {$batch->quantity} units",
            ],
        };

        $page = $query->orderBy('id')->simplePaginate(25);

        return response()->json([
            'items' => $page->getCollection()->map(fn ($record) => ['value' => (string) $record->id, 'label' => $label($record)]),
            'hasMore' => $page->hasMorePages(),
        ]);
    }
}
