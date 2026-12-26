<?php

namespace App\Console\Commands;

use App\Chatbot\ProviderException;
use App\Chatbot\RebuildChatbotEmbeddings;
use DomainException;
use Illuminate\Console\Command;

class ReindexChatbotEmbeddings extends Command
{
    protected $signature = 'chatbot:reindex
        {--embedding-model= : Activate this model after all embeddings have been rebuilt}';

    protected $description = 'Rebuild catalogue and active store knowledge embeddings and publish them together';

    public function handle(RebuildChatbotEmbeddings $rebuild): int
    {
        $requestedModel = $this->option('embedding-model');

        if ($this->input->hasParameterOption('--embedding-model') && (! is_string($requestedModel) || trim($requestedModel) === '')) {
            $this->error('Provide a model ID with --embedding-model.');

            return self::INVALID;
        }

        $published = '';
        try {
            $rebuild->run(is_string($requestedModel) ? trim($requestedModel) : null, function (string $state, int $count, int $total, string $model) use (&$published): void {
                if ($state === 'completed') {
                    $published = "Published {$count} embeddings using {$model}.";
                } elseif ($state === 'preparing' && $count === 0) {
                    $this->info("Rebuilding embeddings with {$model}.");
                } elseif ($state === 'preparing' && $count % 100 === 0) {
                    $this->line("Prepared {$count} embeddings.");
                }
            });
        } catch (ProviderException|DomainException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $this->info($published);

        return self::SUCCESS;
    }
}
