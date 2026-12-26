<?php

use Database\Seeders\MeridianFoodInformationSeeder;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        (new MeridianFoodInformationSeeder)->run();
    }

    public function down(): void
    {
        // Product information can be edited after the backfill.
    }
};
