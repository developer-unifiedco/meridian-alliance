<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['country_code', 'code', 'is_active', 'type', 'value', 'minimum_subtotal', 'starts_at', 'ends_at'])]
class DiscountCode extends Model
{
    public const string PERCENT = 'percent';

    public const string FIXED = 'fixed';

    public $timestamps = false;

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'value' => 'decimal:2', 'minimum_subtotal' => 'decimal:2',
            'starts_at' => 'immutable_datetime', 'ends_at' => 'immutable_datetime'];
    }

    public function isAvailable(): bool
    {
        $now = now();

        return $this->is_active && (! $this->starts_at || $this->starts_at <= $now)
            && (! $this->ends_at || $this->ends_at > $now);
    }

    public function amount(int $subtotal): int
    {
        if (! $this->isAvailable() || $subtotal < (int) round((float) $this->minimum_subtotal * 1000)) {
            return 0;
        }

        $amount = $this->type === self::PERCENT
            ? intdiv($subtotal * (int) round((float) $this->value * 100) + 50_000, 100_000) * 10
            : (int) round((float) $this->value * 1000);

        return min($subtotal, $amount);
    }
}
