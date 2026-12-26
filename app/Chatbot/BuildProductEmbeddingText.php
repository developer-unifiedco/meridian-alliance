<?php

namespace App\Chatbot;

use App\Models\Product;
use App\Models\ProductVariant;

final class BuildProductEmbeddingText
{
    public function __invoke(Product $product): string
    {
        $product->loadMissing(['category.parent', 'variants']);

        $category = $product->category;
        $categories = array_filter(
            [$category?->parent?->name, $category?->name],
            static fn (?string $name): bool => $name !== null && $name !== '',
        );
        $variants = $product->variants
            ->filter(static fn (ProductVariant $variant): bool => $variant->is_active)
            ->map(static fn (ProductVariant $variant): string => trim($variant->name))
            ->filter(static fn (string $name): bool => $name !== '')
            ->uniqueStrict()
            ->sort(SORT_STRING)
            ->all();

        $fields = [
            'Category' => implode(' / ', $categories),
            'Description' => $product->description,
            'Use cases' => $product->use_cases,
            'Search aliases' => $product->search_aliases,
            'Options' => implode(', ', $variants),
        ];

        $lines = [trim($product->name)];

        foreach ($fields as $label => $value) {
            $text = trim($value ?? '');

            if ($text !== '') {
                $lines[] = $label.': '.$text;
            }
        }

        return implode("\n", $lines);
    }
}
