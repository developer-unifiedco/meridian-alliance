<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property list<array{id: int, quantity: int, name: string, variant: string}> $items
 * @property string $status
 */
#[Fillable(['request_key', 'status', 'items', 'reason', 'customer_message', 'reviewed_by_admin_id', 'completed_by_admin_id', 'refund_transaction_id'])]
class OrderReturn extends Model
{
    public const string REQUESTED = 'requested';

    public const string APPROVED = 'approved';

    public const string DECLINED = 'declined';

    public const string COMPLETED = 'completed';

    public const array OPEN = [self::REQUESTED, self::APPROVED];

    protected function casts(): array
    {
        return ['items' => 'array'];
    }

    /** @return BelongsTo<Transaction, $this> */
    public function refund(): BelongsTo
    {
        return $this->belongsTo(Transaction::class, 'refund_transaction_id');
    }
}
