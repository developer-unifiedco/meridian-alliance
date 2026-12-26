<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('countries', function (Blueprint $table) {
            $table->string('code', 2)->primary();
            $table->string('currency_code', 3);
            $table->boolean('is_active')->default(false);
            $table->timestamps();
        });

        Schema::create('warehouses', function (Blueprint $table) {
            $table->id();
            $table->string('country_code', 2)->unique();
            $table->foreign('country_code')->references('code')->on('countries')->restrictOnDelete();
            $table->string('name', 120);
            $table->timestamps();
        });

        $now = now();
        DB::table('countries')->insert([
            ['code' => 'QA', 'currency_code' => 'QAR', 'is_active' => true, 'created_at' => $now, 'updated_at' => $now],
            ['code' => 'AE', 'currency_code' => 'AED', 'is_active' => true, 'created_at' => $now, 'updated_at' => $now],
        ]);
        DB::table('warehouses')->insert([
            ['country_code' => 'QA', 'name' => 'Qatar warehouse', 'created_at' => $now, 'updated_at' => $now],
            ['country_code' => 'AE', 'name' => 'UAE warehouse', 'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('warehouses');
        Schema::dropIfExists('countries');
    }
};
