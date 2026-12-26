<?php

namespace App\Chatbot;

use App\Jobs\EmbedProductJob;
use App\Models\ChatbotSettings;
use App\Models\Product;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

final readonly class QueueProductEmbeddings
{
    public function __construct(private BuildProductEmbeddingText $buildText) {}

    /**
     * @param  Builder<Product>  $products
     */
    public function afterCommit(Builder $products): void
    {
        DB::afterCommit(fn () => $this->dispatch($products));
    }

    /**
     * @param  Builder<Product>  $products
     */
    public function dispatch(Builder $products): void
    {
        if (! ChatbotSettings::current()->hasValidatedKey()) {
            return;
        }

        foreach ($products->with(['category.parent', 'variants'])->lazyById(100) as $product) {
            $hash = hash('sha256', ($this->buildText)($product));

            if (! $product->hasEmbeddingFor($hash)) {
                EmbedProductJob::dispatch($product->id);
            }
        }
    }
}
