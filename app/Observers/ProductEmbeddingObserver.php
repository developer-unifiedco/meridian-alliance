<?php

namespace App\Observers;

use App\Chatbot\QueueProductEmbeddings;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;

final readonly class ProductEmbeddingObserver
{
    public function __construct(private QueueProductEmbeddings $queue) {}

    public function created(Product|ProductVariant|Category $record): void
    {
        if ($record instanceof Product) {
            $this->queue->afterCommit(Product::query()->whereKey($record->id));
        } elseif ($record instanceof ProductVariant) {
            $this->queue->afterCommit(Product::query()->whereKey($record->product_id));
        }
    }

    public function updated(Product|ProductVariant|Category $record): void
    {
        if ($record instanceof Product && $record->wasChanged(['name', 'category_id', 'description', 'use_cases', 'search_aliases'])) {
            $this->queue->afterCommit(Product::query()->whereKey($record->id));
        }

        if ($record instanceof ProductVariant && $record->wasChanged(['product_id', 'name', 'is_active'])) {
            $productIds = array_unique([$record->getOriginal('product_id'), $record->product_id]);
            $this->queue->afterCommit(Product::query()->whereKey($productIds));
        }

        if ($record instanceof Category && $record->wasChanged(['name', 'parent_id'])) {
            $products = Product::query()->where(function ($query) use ($record): void {
                $query->where('category_id', $record->id);

                if ($record->wasChanged('name')) {
                    $query->orWhereRelation('category', 'parent_id', $record->id);
                }
            });
            $this->queue->afterCommit($products);
        }
    }

    public function deleted(Product|ProductVariant|Category $record): void
    {
        if ($record instanceof ProductVariant) {
            $this->queue->afterCommit(Product::query()->whereKey($record->product_id));
        }
    }
}
