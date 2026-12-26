<?php

namespace App\Chatbot;

use App\Inventory\StockLevels;
use App\Models\Country;
use App\Models\ProductVariant;
use App\Support\ShoppingCountry;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

final class SearchProductVariants
{
    private const string IN_STOCK = StockLevels::AVAILABLE.' > 0';

    private const string PRICE = 'COALESCE(market_price.offer_price, market_price.regular_price)';

    public static function market(): ?Country
    {
        return ShoppingCountry::fromRequest(request())->current;
    }

    public static function currency(): string
    {
        return self::market()?->currency_code ?? 'QAR';
    }

    public static function hasAvailableProducts(): bool
    {
        return self::available()->useWritePdo()->exists();
    }

    /** @return EloquentBuilder<ProductVariant> */
    public static function available(): EloquentBuilder
    {
        return self::activeWithStock()
            ->join('products', 'products.id', '=', 'product_variants.product_id')
            ->where('products.is_active', true)
            ->whereRaw(self::IN_STOCK);
    }

    public static function summary(): Builder
    {
        $shortLabel = <<<'SQL'
            regexp_replace(
                product_variants.name,
                '^[[:space:]]*[0-9]+[[:space:]]*[-–—][[:space:]]*|[[:space:]]*[-–—][[:space:]]*[0-9]+[[:space:]]*$|\([^()]*\)[[:space:]]*$',
                '', 'g'
            )
            SQL;

        $queries = DB::query()->selectRaw(
            self::normalized('search_input.english_text').' AS english, '
            .self::normalized('search_input.original_text').' AS original',
        );

        $variants = self::activeWithStock()
            ->whereColumn('product_variants.product_id', 'products.id')
            ->selectRaw(self::normalized('product_variants.name').' AS option_name')
            ->selectRaw(self::normalized($shortLabel).' AS short_name')
            ->selectRaw(self::IN_STOCK.' AND (search_input.max_price IS NULL OR '.self::PRICE.' <= search_input.max_price) AS eligible');

        $componentName = self::normalized('label_component');

        // Match complete option names as well as sizes and colours inside a combined label.
        $matched = DB::query()->fromSub($variants, 'variant')
            ->crossJoinSub($queries, 'phrases')
            ->select('variant.*')
            ->selectRaw(<<<SQL
                ARRAY(
                    SELECT DISTINCT term
                    FROM (
                        SELECT variant.option_name AS term
                        UNION ALL
                        SELECT variant.short_name
                        UNION ALL
                        SELECT {$componentName}
                        FROM regexp_split_to_table(variant.name, '[/|()]') AS component(label_component)
                        UNION ALL
                        SELECT parts[1]
                        FROM regexp_matches(variant.option_name,
                            '(?<!\\S)(
                                [0-9]+(?:[.][0-9]+)?[ ](?:fl[ ]oz|ml|cl|l|mg|g|kg|oz|lb|mm|cm|inch|inches)
                                |black|white|red|blue|green|pink|purple|orange|yellow|brown|colou?rless
                                |beige|gr[ea]y|gold|silver|bronze|navy|maroon|burgundy|coral|mauve
                            )(?!\\S)',
                            'gx') AS part(parts)
                    ) AS terms
                    WHERE term NOT IN ('', 'standard', 'default')
                      AND (
                          strpos(' ' || phrases.english || ' ', ' ' || term || ' ') > 0
                          OR strpos(' ' || phrases.original || ' ', ' ' || term || ' ') > 0
                      )
                    ORDER BY term
                ) AS matched_terms
                SQL);

        return DB::query()->fromSub($matched, 'options')
            ->selectRaw(<<<'SQL'
                jsonb_agg(jsonb_build_object(
                    'variant_id', id, 'name', name, 'price', price::text,
                    'in_stock', in_stock, 'eligible', eligible, 'matched_options', matched_terms
                ) ORDER BY eligible DESC,
                    CASE WHEN search_input.cheapest_first THEN price END,
                    cardinality(matched_terms) DESC,
                    CASE WHEN search_input.max_price IS NOT NULL THEN price END,
                    is_default DESC, sort_order, id) AS variants,
                MIN(price) FILTER (WHERE in_stock) AS min_price,
                MAX(price) FILTER (WHERE in_stock) AS max_price,
                MAX(cardinality(matched_terms)) FILTER (WHERE eligible) AS match_count
                SQL)
            ->havingRaw('bool_or(eligible)');
    }

    /** @return EloquentBuilder<ProductVariant> */
    public static function activeWithStock(): EloquentBuilder
    {
        $market = self::market();
        $country = $market?->code;
        $query = ProductVariant::query();
        StockLevels::joinAvailability($query, $market?->warehouse);

        return $query
            ->join('variant_market_prices as market_price', 'market_price.product_variant_id', '=', 'product_variants.id')
            ->where('market_price.country_code', $country)
            ->whereHas('product', fn ($products) => $products->listedIn($country))
            ->where('product_variants.is_active', true)
            ->select([
                'product_variants.id', 'product_variants.product_id', 'product_variants.name',
                'product_variants.is_default', 'product_variants.sort_order',
            ])
            ->selectRaw(self::PRICE.' AS price')
            ->selectRaw(self::IN_STOCK.' AS in_stock');
    }

    /**
     * @param  literal-string  $column
     * @return literal-string
     */
    private static function normalized(string $column): string
    {
        return <<<SQL
            trim(replace(regexp_replace(
                regexp_replace(lower({$column}), '(?<=[0-9])(?=[[:alpha:]])', ' ', 'g'),
                '(?:[^[:alnum:].,]|(?<![0-9])[.,]|[.,](?![0-9]))+',
                ' ', 'g'
            ), ',', '.'))
            SQL;
    }
}
