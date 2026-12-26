<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * @property int $id
 * @property string $status
 * @property int $prepared
 * @property int $total
 * @property string|null $error
 * @property CarbonImmutable $created_at
 * @property CarbonImmutable|null $started_at
 * @property CarbonImmutable|null $finished_at
 */
#[Fillable(['status', 'prepared', 'total', 'error', 'started_at', 'finished_at'])]
class ChatbotReindexRun extends Model
{
    public const int WORKER_TIMEOUT = 1800;

    public const int QUEUE_WAIT_LIMIT = 900;

    public const array ACTIVE_STATUSES = ['queued', 'preparing', 'publishing'];

    public function isActive(): bool
    {
        return in_array($this->status, self::ACTIVE_STATUSES, true);
    }

    public function expiredMessage(): ?string
    {
        if (! $this->isActive()) {
            return null;
        }

        if ($this->started_at === null) {
            return $this->created_at->addSeconds(self::QUEUE_WAIT_LIMIT)->isPast()
                ? 'The re-index worker did not pick up this request. Check the worker and try again.'
                : null;
        }

        return $this->started_at->addSeconds(self::WORKER_TIMEOUT + 60)->isPast()
            ? 'The re-index worker stopped before finishing. Check the worker and try again.'
            : null;
    }

    /**
     * @return array{status: string, prepared: int, total: int, error: ?string}
     */
    public function statusPayload(): array
    {
        $expiry = $this->expiredMessage();

        return [
            'status' => $expiry === null ? $this->status : 'failed',
            'prepared' => $this->prepared,
            'total' => $this->total,
            'error' => $expiry ?? $this->error,
        ];
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'started_at' => 'immutable_datetime',
            'finished_at' => 'immutable_datetime',
        ];
    }
}
