<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * @property int|null $product_variant_id
 * @property list<array{batch_id: int, quantity: int, expires_at: string|null}>|null $batch_allocations
 */
#[Fillable(['product_variant_id', 'quantity', 'batch_allocations'])]
class CheckoutReservationItem extends Model
{
    public $timestamps = false;

    protected function casts(): array
    {
        return ['batch_allocations' => 'array'];
    }
}
