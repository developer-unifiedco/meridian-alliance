<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('site_settings', function (Blueprint $table) {
            $table->string('delivery_coverage', 20)->default('qatar');
            $table->json('delivery_postcodes')->nullable();
            $table->unsignedSmallInteger('delivery_min_days')->nullable();
            $table->unsignedSmallInteger('delivery_max_days')->nullable();
        });
        Schema::create('delivery_product_rates', function (Blueprint $table) {
            $table->foreignId('product_id')->primary()->constrained()->cascadeOnDelete();
            $table->decimal('fee', 9, 2);
        });
        Schema::table('user_addresses', function (Blueprint $table) {
            $table->char('country_code', 2)->default('QA');
        });
        Schema::table('orders', function (Blueprint $table) {
            $table->unsignedSmallInteger('delivery_min_days')->nullable();
            $table->unsignedSmallInteger('delivery_max_days')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn(['delivery_min_days', 'delivery_max_days']));
        Schema::table('user_addresses', fn (Blueprint $table) => $table->dropColumn('country_code'));
        Schema::dropIfExists('delivery_product_rates');
        Schema::table('site_settings', fn (Blueprint $table) => $table->dropColumn([
            'delivery_coverage', 'delivery_postcodes', 'delivery_min_days', 'delivery_max_days',
        ]));
    }
};
