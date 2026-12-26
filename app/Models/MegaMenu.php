<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Schema;

class MegaMenu extends Model
{
    protected function casts(): array
    {
        return ['tabs' => 'array', 'enabled' => 'boolean', 'revision' => 'integer'];
    }

    public static function settings(): ?self
    {
        return Schema::hasTable('mega_menus') ? self::query()->find(1) : null;
    }
}
