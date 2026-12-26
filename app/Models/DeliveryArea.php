<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['country_code', 'match_key', 'name', 'name_ar', 'fee'])]
class DeliveryArea extends Model
{
    public $timestamps = false;

    protected function casts(): array
    {
        return ['fee' => 'decimal:2'];
    }
}
