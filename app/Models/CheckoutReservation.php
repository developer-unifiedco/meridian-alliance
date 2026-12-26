<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property Carbon $expires_at
 * @property Carbon|null $payment_due_at
 * @property Carbon|null $verified_at
 * @property int $warehouse_id
 */
#[Fillable(['warehouse_id', 'user_id', 'token', 'status', 'expires_at', 'payment_due_at', 'verified_at'])]
class CheckoutReservation extends Model
{
    public const string HELD = 'held';

    public const string PENDING = 'payment_pending';

    public const string RELEASED = 'released';

    public const string EXPIRED = 'expired';

    public const string CONSUMED = 'consumed';

    public const string FAILED = 'payment_failed';

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'payment_due_at' => 'datetime',
            'verified_at' => 'datetime',
        ];
    }

    /** @return HasMany<CheckoutReservationItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(CheckoutReservationItem::class);
    }

    public function canPay(): bool
    {
        return $this->status === self::HELD && $this->expires_at->isFuture();
    }
}
