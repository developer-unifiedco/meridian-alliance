<?php

use Database\Seeders\MeridianCatalogueCopySeeder;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        (new MeridianCatalogueCopySeeder)->run();
    }

    public function down(): void
    {
        // Published catalogue copy may have been edited since the backfill.
    }
};
