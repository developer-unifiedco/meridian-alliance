<?php

namespace App\Chatbot;

use App\Models\Product;
use App\Models\ProductVariant;

/**
 * @phpstan-type ProductDetails array{
 *     product_id: int,
 *     name: string,
 *     description: ?string,
 *     currency: string,
 *     variants: list<array{variant_id: int, name: string, price: string, in_stock: bool}>
 * }
 */
final class GetProductDetails
{
    /** @return ProductDetails|null */
    public function __invoke(int $productId): ?array
    {
        $variants = SearchProductVariants::activeWithStock()
            ->where('product_variants.product_id', $productId);

        $rows = Product::query()
            ->useWritePdo()
            ->whereKey($productId)
            ->listedIn(SearchProductVariants::market()?->code)
            ->leftJoinSub($variants, 'active_variants', 'active_variants.product_id', '=', 'products.id')
            ->withCasts(['variant_price' => ProductVariant::PRICE_CAST, 'in_stock' => 'boolean'])
            ->orderByDesc('active_variants.is_default')
            ->orderBy('active_variants.sort_order')
            ->orderBy('active_variants.id')
            ->get([
                'products.id', 'products.name', 'products.description',
                'active_variants.id AS variant_id', 'active_variants.name AS variant_name',
                'active_variants.price AS variant_price', 'active_variants.in_stock',
            ]);

        $product = $rows->first();

        if ($product === null) {
            return null;
        }

        $options = [];
        foreach ($rows as $row) {
            $variantId = $row->getAttribute('variant_id');
            if ($variantId !== null) {
                $options[] = [
                    'variant_id' => (int) $variantId,
                    'name' => (string) $row->getAttribute('variant_name'),
                    'price' => (string) $row->getAttribute('variant_price'),
                    'in_stock' => (bool) $row->getAttribute('in_stock'),
                ];
            }
        }

        return [
            'product_id' => (int) $product->id,
            'name' => $product->name,
            'description' => $product->description,
            'currency' => SearchProductVariants::currency(),
            'variants' => $options,
        ];
    }
}
