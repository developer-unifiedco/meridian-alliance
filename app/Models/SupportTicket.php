<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['order_id', 'subject', 'status', 'accepted_by_admin_id', 'accepted_at', 'resolved_by_admin_id', 'resolved_at'])]
class SupportTicket extends Model
{
    public const string PENDING = 'pending';

    public const string OPEN = 'open';

    public const string RESOLVED = 'resolved';

    public const array STATUSES = [self::PENDING, self::OPEN, self::RESOLVED];

    protected function casts(): array
    {
        return ['accepted_at' => 'datetime', 'resolved_at' => 'datetime'];
    }

    /** @return BelongsTo<Order, $this> */
    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    /** @return HasMany<SupportMessage, $this> */
    public function messages(): HasMany
    {
        return $this->hasMany(SupportMessage::class);
    }

    /** @return HasOne<SupportMessage, $this> */
    public function latestMessage(): HasOne
    {
        return $this->hasOne(SupportMessage::class)->latestOfMany();
    }
}
