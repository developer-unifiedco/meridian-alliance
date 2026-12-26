<?php

use Database\Seeders\MeridianCollectionSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::table('products')->exists()) {
            (new MeridianCollectionSeeder)->run();
        }
    }

    public function down(): void
    {
        // Merchandising collections can be edited after creation.
    }
};
