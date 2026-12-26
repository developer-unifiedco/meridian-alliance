<?php

namespace App\Http\Controllers\Admin;

use App\Catalogue\MarketPricing;
use App\Http\Controllers\Controller;
use App\Models\Country;
use App\Models\DiscountCode;
use App\Models\VariantMarketPrice;
use App\Support\AdminWarehouse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class OffersController extends Controller
{
    public function index(Request $request): Response
    {
        abort_unless($request->user('admin')?->is_active, 403);
        $country = AdminWarehouse::fromRequest($request)->market();

        return Inertia::render('admin/offers', [
            'country' => $country->shoppingOption(),
            'discounts' => $country->discountCodes()->orderBy('code')->paginate(15, pageName: 'codes_page')
                ->appends($request->only('offers_page'))->through(fn (DiscountCode $code) => [
                    ...$code->only(['code', 'type', 'value', 'minimum_subtotal', 'is_active']),
                    'starts_at' => $code->starts_at?->format('Y-m-d\TH:i'),
                    'ends_at' => $code->ends_at?->format('Y-m-d\TH:i'),
                    'status' => $code->isAvailable() ? 'Active' : (! $code->is_active ? 'Paused' : ($code->starts_at?->isFuture() ? 'Scheduled' : 'Ended')),
                ]),
            'offers' => VariantMarketPrice::query()->where('country_code', $country->code)
                ->whereNotNull('offer_price')->with('variant.product')->orderBy('product_variant_id')
                ->paginate(15, pageName: 'offers_page')->appends($request->only('codes_page'))->through(fn (VariantMarketPrice $price) => [
                    'variant' => (string) $price->product_variant_id,
                    'label' => $price->variant->product->name.' · '.$price->variant->name.' · '.$price->variant->sku,
                    'regular_price' => $price->regular_price,
                    'offer_price' => $price->offer_price,
                    'starts_at' => $price->offer_starts_at?->format('Y-m-d\TH:i'),
                    'ends_at' => $price->offer_ends_at?->format('Y-m-d\TH:i'),
                    'status' => $price->activeOfferPrice() !== null ? 'Active' : ($price->offer_starts_at?->isFuture() ? 'Scheduled' : 'Ended'),
                ]),
        ]);
    }

    private function dates(): array
    {
        return [
            'starts_at' => ['nullable', 'date_format:Y-m-d\TH:i'],
            'ends_at' => ['nullable', 'date_format:Y-m-d\TH:i', Rule::when(filled(request('starts_at')), 'after:starts_at')],
        ];
    }

    public function discount(Request $request, Country $country): RedirectResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);
        $country = AdminWarehouse::fromRequest($request)->market($country);
        $data = $request->validate([
            'code' => ['required', 'string', 'max:32', 'regex:/\A[A-Z0-9][A-Z0-9_-]*\z/iD'],
            'type' => ['required', Rule::in([DiscountCode::PERCENT, DiscountCode::FIXED])],
            'value' => ['required', 'numeric', 'decimal:0,2', 'between:0.01,9999999.99'],
            'minimum_subtotal' => ['nullable', 'numeric', 'decimal:0,2', 'between:0,9999999.99'],
            'is_active' => ['required', 'boolean'],
            ...$this->dates(),
        ]);
        if ($data['type'] === DiscountCode::PERCENT && (float) $data['value'] > 100) {
            throw ValidationException::withMessages(['value' => 'Enter a percentage between 0.01 and 100.']);
        }
        $data['code'] = strtoupper($data['code']);
        DB::transaction(function () use ($country, $data): void {
            $current = Country::query()->lockForUpdate()->findOrFail($country->code);
            $current->discountCodes()->updateOrCreate(['code' => $data['code']], $data);
        }, attempts: 3);

        return back(303)->with('success', 'Discount code saved.');
    }

    public function product(Request $request, Country $country): RedirectResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);
        $country = AdminWarehouse::fromRequest($request)->market($country);
        $data = $request->validate([
            'variant' => ['required', 'integer', 'min:1'],
            'offer_price' => MarketPricing::amountRules($country),
            ...$this->dates(),
        ]);
        DB::transaction(function () use ($country, $data): void {
            $market = Country::query()->lockForUpdate()->findOrFail($country->code);
            $price = VariantMarketPrice::query()->where('country_code', $market->code)
                ->where('product_variant_id', $data['variant'])->lockForUpdate()->first();
            if (! $price || $market->currency_code !== $country->currency_code) {
                throw ValidationException::withMessages(['variant' => 'Choose a variant with a regular price in this market.']);
            }
            $offer = $data['offer_price'] ?? null;
            if ($offer !== null && (float) $offer >= (float) $price->regular_price) {
                throw ValidationException::withMessages(['offer_price' => 'Enter an offer price below the regular price.']);
            }
            $price->update([
                'offer_price' => $offer,
                'offer_starts_at' => $offer === null ? null : ($data['starts_at'] ?? null),
                'offer_ends_at' => $offer === null ? null : ($data['ends_at'] ?? null),
            ]);
        }, attempts: 3);

        return back(303)->with('success', 'Product offer saved.');
    }
}
