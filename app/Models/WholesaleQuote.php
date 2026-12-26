<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property list<array{sku: string, name: string, pack: string, weight: string, cartonSize: int, cartons: int}> $items
 * @property Carbon|null $sent_at
 */
#[Fillable(['request_key', 'reference', 'request_hash', 'company', 'email', 'country_code', 'destination', 'items', 'reply', 'sent_at', 'sent_by_admin_id'])]
class WholesaleQuote extends Model
{
    protected function casts(): array
    {
        return ['items' => 'array', 'sent_at' => 'datetime'];
    }
}
