<?php

namespace App\Http\Controllers;

use App\Checkout\CheckoutReservations;
use App\Checkout\PaymentOptions;
use App\Homepage\Catalogue;
use App\Inventory\RetailAvailability;
use App\Support\ShoppingCountry;
use App\Support\StorefrontLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class BagQuoteController extends Controller
{
    public function __invoke(Request $request, CheckoutReservations $reservations, PaymentOptions $paymentOptions): JsonResponse
    {
        $validated = $request->validate([
            'items' => ['required', 'array', 'list', 'min:1', 'max:100'],
            'items.*' => ['required', 'array:productId,variantId'],
            'items.*.productId' => ['required', 'integer', 'min:1'],
            'items.*.variantId' => ['nullable', 'integer', 'min:1'],
        ]);
        $items = collect($validated['items']);
        $country = ShoppingCountry::fromRequest($request)->current;
        $customer = $request->user('web');
        $token = $request->session()->get('checkout.number');
        $hold = $customer && $token ? $reservations->forCustomer($customer, $token) : null;
        $ownHold = $hold?->canPay() && $hold->warehouse_id === $country?->warehouse?->id ? $hold->id : null;
        $variants = collect();

        if ($country) {
            $legacy = $items->filter(fn (array $item) => empty($item['variantId']))->pluck('productId');
            $variants = RetailAvailability::query($country, $ownHold)
                ->where(fn ($query) => $query->whereKey($items->pluck('variantId')->filter()->all())
                    ->orWhereIn('product_variants.product_id', $legacy))
                ->with('product:id,name,name_ar')
                ->addSelect(['image_path' => Catalogue::variantPhotoPath()])
                ->orderByDesc('product_variants.is_default')->orderBy('product_variants.sort_order')->orderBy('product_variants.id')
                ->get();
        }

        $byId = $variants->keyBy('id');
        $byProduct = $variants->groupBy('product_id');
        $lines = $items->map(function (array $item) use ($byId, $byProduct) {
            $variant = isset($item['variantId'])
                ? $byId->get($item['variantId'])
                : $byProduct->get($item['productId'])?->first();

            if (! $variant || $variant->product_id !== (int) $item['productId']) {
                return null;
            }

            $price = $variant->cataloguePrice();

            return [
                'productId' => (int) $item['productId'],
                'requestedVariantId' => isset($item['variantId']) ? (int) $item['variantId'] : null,
                'variantId' => $variant->id,
                'productName' => StorefrontLocale::text($variant->product, 'name', ''),
                'variantName' => StorefrontLocale::text($variant, 'name', ''),
                'image' => get_file_asset($variant->image_path),
                'href' => route('products.show', ['id' => $variant->product_id, 'variant' => $variant->id], false),
                'unitAmount' => (int) round($price['price'] * 1000),
                'regularAmount' => $price['compareAt'] === null ? null : (int) round($price['compareAt'] * 1000),
                'availableQuantity' => max(0, min(99, (int) $variant->available_quantity)),
            ];
        });

        return response()->json([
            'countryCode' => $country?->code,
            'currency' => $country?->currency_code,
            'canCheckout' => $country?->canDeliver() && $paymentOptions->forCountry($country) !== [],
            'lines' => $lines,
        ], headers: ['Cache-Control' => 'private, no-store']);
    }
}
