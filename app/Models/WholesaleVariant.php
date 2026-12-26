<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['sku', 'carton_size', 'unit', 'net_weight_grams', 'is_active'])]
class WholesaleVariant extends Model
{
    public const string PACK = 'pack';

    public const string PIECE = 'piece';

    protected function casts(): array
    {
        return [
            'carton_size' => 'integer',
            'net_weight_grams' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    /** @return BelongsTo<WholesaleProduct, $this> */
    public function product(): BelongsTo
    {
        return $this->belongsTo(WholesaleProduct::class, 'wholesale_product_id');
    }
}
