<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;

class PruneChatbotHistory extends Command
{
    private const int BATCH_SIZE = 1000;

    protected $signature = 'chatbot:prune {--dry-run : Count eligible rows without deleting them}';

    protected $description = 'Remove chatbot messages and unmatched queries past their retention limits';

    public function handle(): int
    {
        $retention = [
            'chat_messages' => Config::integer('chatbot.retention.message_days'),
            'chatbot_unmatched_queries' => Config::integer('chatbot.retention.unmatched_query_days'),
        ];

        if (min($retention) < 1) {
            $this->error('Both chatbot retention periods must be at least one day.');

            return self::FAILURE;
        }

        $now = now()->toImmutable();
        $dryRun = $this->option('dry-run');

        foreach ($retention as $table => $days) {
            $expired = DB::table($table)->useWritePdo()->where('created_at', '<', $now->subDays($days));
            $count = 0;

            if ($dryRun) {
                $count = $expired->count();
            } else {
                $batch = $expired->orderBy('created_at')->limit(self::BATCH_SIZE);
                do {
                    $deleted = $batch->delete();
                    $count += $deleted;
                } while ($deleted === self::BATCH_SIZE);
            }

            $action = $dryRun ? 'would remove' : 'removed';
            $this->line("{$table}: {$action} {$count} row(s).");
        }

        return self::SUCCESS;
    }
}
