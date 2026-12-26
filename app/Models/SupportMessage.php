<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['body', 'from_admin', 'admin_id'])]
class SupportMessage extends Model
{
    protected function casts(): array
    {
        return ['from_admin' => 'boolean'];
    }
}
