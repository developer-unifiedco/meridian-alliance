<?php

namespace App\Catalogue;

use App\Models\Country;
use App\Support\CurrencyPrecision;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * @phpstan-type CopyRow array{
 *   variantId: int, productId: int, productName: string, sku: string,
 *   fromRegular: ?string, fromOffer: ?string, regular: ?string, offer: ?string,
 *   offerOmitted: bool, sourceListed: bool, status: 'copy'|'existing'|'missing'|'out_of_range'
 * }
 * @phpstan-type CopyPreview array{
 *   sourceCurrency: string, targetCurrency: string, fingerprint: string,
 *   counts: array{copy: int, existing: int, missing: int, out_of_range: int, offerOmitted: int},
 *   rows: list<CopyRow>
 * }
 */
final class MarketPriceCopy
{
    /** @return CopyPreview */
    public function preview(Country $source, string $destinationCode, string $destinationCurrency, string $rate): array
    {
        $factor = BigDecimal::of($rate);
        $precision = CurrencyPrecision::for($destinationCurrency);
        $variants = DB::table('product_variants as variants')
            ->join('products', 'products.id', '=', 'variants.product_id')
            ->leftJoin('variant_market_prices as source_price', fn (JoinClause $join) => $join
                ->on('source_price.product_variant_id', '=', 'variants.id')->where('source_price.country_code', $source->code))
            ->leftJoin('variant_market_prices as target_price', fn (JoinClause $join) => $join
                ->on('target_price.product_variant_id', '=', 'variants.id')->where('target_price.country_code', $destinationCode))
            ->leftJoin('product_markets as source_market', fn (JoinClause $join) => $join
                ->on('source_market.product_id', '=', 'products.id')->where('source_market.country_code', $source->code))
            ->orderBy('products.name')->orderBy('products.id')->orderBy('variants.sort_order')->orderBy('variants.id')
            ->get([
                'variants.id as variant_id', 'variants.sku', 'products.id as product_id', 'products.name as product_name',
                'source_price.regular_price', 'source_price.offer_price', 'source_price.offer_starts_at',
                'source_price.offer_ends_at', 'target_price.id as target_price_id',
                'source_market.is_active as source_listed',
            ]);

        $rows = [];
        $counts = ['copy' => 0, 'existing' => 0, 'missing' => 0, 'out_of_range' => 0, 'offerOmitted' => 0];
        foreach ($variants as $variant) {
            $fromRegular = $variant->regular_price === null ? null : (string) $variant->regular_price;
            $untimed = $variant->offer_starts_at === null && $variant->offer_ends_at === null;
            $fromOffer = $variant->offer_price === null || ! $untimed ? null : (string) $variant->offer_price;
            $regular = $fromRegular === null ? null : $this->convert($fromRegular, $factor, $precision);
            $status = match (true) {
                $variant->target_price_id !== null => 'existing',
                $fromRegular === null => 'missing',
                $regular === null => 'out_of_range',
                default => 'copy',
            };
            $offer = $status === 'copy' && $fromOffer !== null ? $this->convert($fromOffer, $factor, $precision) : null;
            if ($offer !== null && $offer->isGreaterThanOrEqualTo($regular)) {
                $offer = null;
            }
            $offerOmitted = $status === 'copy' && $fromOffer !== null && $offer === null;

            $rows[] = [
                'variantId' => (int) $variant->variant_id,
                'productId' => (int) $variant->product_id,
                'productName' => $variant->product_name,
                'sku' => $variant->sku,
                'fromRegular' => $fromRegular,
                'fromOffer' => $fromOffer,
                'regular' => $status === 'copy' ? (string) $regular : null,
                'offer' => $offer === null ? null : (string) $offer,
                'offerOmitted' => $offerOmitted,
                'sourceListed' => (bool) $variant->source_listed,
                'status' => $status,
            ];
            $counts[$status]++;
            $counts['offerOmitted'] += (int) $offerOmitted;
        }

        return [
            'sourceCurrency' => $source->currency_code,
            'targetCurrency' => $destinationCurrency,
            'fingerprint' => hash('sha256', json_encode([
                $source->code, $source->currency_code, $destinationCode, $destinationCurrency, (string) $factor, $rows,
            ], JSON_THROW_ON_ERROR)),
            'counts' => $counts,
            'rows' => $rows,
        ];
    }

    /** Call in the transaction that saves the destination, with the source and destination locked. */
    public function apply(Country $source, Country $destination, string $rate, string $fingerprint): int
    {
        $preview = $this->preview($source, $destination->code, $destination->currency_code, $rate);
        if ($preview['fingerprint'] !== $fingerprint) {
            throw ValidationException::withMessages(['price_copy.fingerprint' => 'Prices or market settings changed. Preview the prices again.']);
        }
        if ($preview['counts']['copy'] === 0) {
            throw ValidationException::withMessages(['price_copy.fingerprint' => 'Choose a source market and rate that produce prices to copy.']);
        }

        $prices = [];
        $markets = [];
        foreach ($preview['rows'] as $row) {
            if ($row['status'] !== 'copy') {
                continue;
            }
            $prices[] = [
                'country_code' => $destination->code,
                'product_variant_id' => $row['variantId'],
                'regular_price' => $row['regular'],
                'offer_price' => $row['offer'],
            ];
            $markets[$row['productId']] = [
                'product_id' => $row['productId'],
                'country_code' => $destination->code,
                'is_active' => $row['sourceListed'],
            ];
        }

        foreach (array_chunk($prices, 200) as $chunk) {
            DB::table('variant_market_prices')->insert($chunk);
        }
        foreach (array_chunk($markets, 200) as $chunk) {
            DB::table('product_markets')->insertOrIgnore($chunk);
        }

        return count($prices);
    }

    /** @param int<0, 3> $precision */
    private function convert(string $amount, BigDecimal $rate, int $precision): ?BigDecimal
    {
        $source = BigDecimal::of($amount);
        $converted = $source->multipliedBy($rate)->toScale($precision, RoundingMode::HalfUp);

        if ($converted->isNegative() || $converted->isGreaterThan('9999999.999')
            || ($source->isPositive() && $converted->isZero())) {
            return null;
        }

        return $converted;
    }
}
