<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('site_settings', function (Blueprint $table) {
            $table->id();
            $table->decimal('delivery_fee', 9, 2)->default(0);
            $table->decimal('free_delivery_threshold', 9, 2)->nullable();
            $table->timestamps();
        });

        DB::table('site_settings')->insert(['id' => 1]);

        Schema::table('orders', function (Blueprint $table) {
            $table->decimal('free_delivery_threshold', 9, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn('free_delivery_threshold');
        });

        Schema::dropIfExists('site_settings');
    }
};
