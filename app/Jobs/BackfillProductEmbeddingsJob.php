<?php

namespace App\Jobs;

use App\Chatbot\QueueProductEmbeddings;
use App\Models\Product;
use Illuminate\Contracts\Queue\ShouldBeUniqueUntilProcessing;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

final class BackfillProductEmbeddingsJob implements ShouldBeUniqueUntilProcessing, ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 60;

    public int $uniqueFor = 3600;

    public function __construct()
    {
        $this->onQueue(EmbedProductJob::QUEUE);
    }

    public function handle(QueueProductEmbeddings $queue): void
    {
        $queue->dispatch(Product::query());
    }
}
