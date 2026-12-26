<?php

namespace App\Http\Controllers;

use App\Models\Cart;
use App\Models\ProductVariant;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

final class AccountBagController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return $this->bag($request->user('web')->cart()->first());
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'requestId' => ['required', 'uuid'],
            'changes' => ['required', 'array', 'list', 'max:200'],
            'changes.*' => ['required', 'array:productId,variantId,quantity'],
            'changes.*.productId' => ['required', 'integer', 'min:1'],
            'changes.*.variantId' => ['nullable', 'integer', 'min:1'],
            'changes.*.quantity' => ['required', 'integer', 'between:-99,99', 'not_in:0'],
        ]);

        return DB::transaction(function () use ($request, $data): JsonResponse {
            $customer = $request->user('web');
            $cart = Cart::query()->firstOrCreate(['user_id' => $customer->id]);
            $cart = Cart::query()->lockForUpdate()->findOrFail($cart->id);

            $recorded = DB::table('cart_bag_requests')->insertOrIgnore([
                'cart_id' => $cart->id,
                'request_id' => $data['requestId'],
            ]);
            if ($recorded) {
                $this->applyChanges($cart, collect($data['changes']));
            }

            return $this->bag($cart);
        }, attempts: 3);
    }

    private function applyChanges(Cart $cart, Collection $changes): void
    {
        $variants = ProductVariant::query()
            ->where(function (Builder $query) use ($changes): void {
                $query->whereKey($changes->pluck('variantId')->filter()->all())
                    ->orWhereIn('product_id', $changes->whereNull('variantId')->pluck('productId'));
            })
            ->orderByDesc('is_default')->orderBy('sort_order')->orderBy('id')->get();
        $byId = $variants->keyBy('id');
        $byProduct = $variants->groupBy('product_id');
        $items = $cart->items()->get()->keyBy('product_variant_id');

        // Remove lines before adding new ones so replacements work in a full bag.
        foreach ($changes->sortBy('quantity') as $change) {
            $variant = isset($change['variantId']) ? $byId->get($change['variantId']) : $byProduct->get($change['productId'])?->first();
            if (! $variant || $variant->product_id !== (int) $change['productId']) {
                continue;
            }

            $item = $items->get($variant->id);
            $quantity = min(99, ($item?->quantity ?? 0) + $change['quantity']);
            if ($quantity <= 0 && $item) {
                $item->delete();
                $items->forget($variant->id);
            } elseif ($quantity > 0 && $item) {
                $item->update(['quantity' => $quantity]);
            } elseif ($quantity > 0 && $items->count() < 100) {
                $items->put($variant->id, $cart->items()->create([
                    'product_variant_id' => $variant->id,
                    'quantity' => $quantity,
                ]));
            }
        }
    }

    private function bag(?Cart $cart): JsonResponse
    {
        $items = $cart?->items()->with('variant.product:id,name')->orderBy('id')->get()->map(fn ($item) => [
            'id' => 'catalogue:'.$item->variant->product_id,
            'variantId' => $item->product_variant_id,
            'quantity' => $item->quantity,
            'productName' => $item->variant->product->name,
            'variantName' => $item->variant->name,
        ]) ?? [];

        return response()->json(['items' => $items], headers: ['Cache-Control' => 'private, no-store']);
    }
}
