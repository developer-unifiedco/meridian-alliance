<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['wholesale_variant_id', 'path'])]
class WholesaleProductAttachment extends Model
{
    public $timestamps = false;
}
