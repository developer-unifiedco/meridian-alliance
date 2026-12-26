<?php

namespace App\Jobs;

use App\Chatbot\ProviderException;
use App\Chatbot\RebuildChatbotEmbeddings;
use App\Models\ChatbotReindexRun;
use DomainException;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\TimeoutExceededException;
use Throwable;

final class ReindexChatbotJob implements ShouldQueue
{
    use Queueable;

    public const string QUEUE = 'chatbot-reindex';

    public int $tries = 1;

    public int $timeout = ChatbotReindexRun::WORKER_TIMEOUT;

    public bool $failOnTimeout = true;

    public function __construct(public readonly int $runId)
    {
        $this->onConnection(self::QUEUE)->onQueue(self::QUEUE)->beforeCommit();
    }

    public function handle(RebuildChatbotEmbeddings $rebuild): void
    {
        $claimed = ChatbotReindexRun::query()->whereKey($this->runId)
            ->where('status', 'queued')
            ->where('created_at', '>=', now()->subSeconds(ChatbotReindexRun::QUEUE_WAIT_LIMIT))
            ->update(['status' => 'preparing', 'started_at' => now()]);

        if ($claimed === 0) {
            return;
        }

        try {
            $rebuild->run(null, function (string $status, int $count, int $total): void {
                $updates = ['status' => $status, 'prepared' => $count, 'total' => $total];

                if ($status === 'completed') {
                    $updates['finished_at'] = now();
                }

                if ($this->updateActiveRun($updates) === 0) {
                    throw new DomainException('This re-index run expired. Start a new run from chatbot settings.');
                }
            });
        } catch (ProviderException|DomainException $exception) {
            $this->markFailed($exception->getMessage());
        }
    }

    public function failed(?Throwable $exception): void
    {
        $this->markFailed($exception instanceof TimeoutExceededException
            ? 'Re-indexing took too long. Try again or run the re-index command for a large catalogue.'
            : 'The re-index worker stopped before finishing. Check the worker and try again.');
    }

    private function markFailed(string $message): void
    {
        $this->updateActiveRun(['status' => 'failed', 'error' => $message, 'finished_at' => now()]);
    }

    /** @param  array<string, mixed>  $updates */
    private function updateActiveRun(array $updates): int
    {
        return ChatbotReindexRun::query()->whereKey($this->runId)
            ->whereIn('status', ChatbotReindexRun::ACTIVE_STATUSES)
            ->update($updates);
    }
}
