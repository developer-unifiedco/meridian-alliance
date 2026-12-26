<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->text('ingredients')->nullable();
            $table->text('allergens')->nullable();
            $table->text('nutrition_facts')->nullable();
            $table->string('shelf_life', 120)->nullable();
            $table->string('origin_country_code', 2)->nullable();
            $table->text('storage_instructions')->nullable();
        });

        Schema::table('product_variants', function (Blueprint $table) {
            $table->string('barcode', 64)->nullable()->unique();
            $table->string('retail_unit', 8)->nullable();
            $table->unsignedInteger('units_per_pack')->nullable();
            $table->unsignedInteger('net_weight_grams')->nullable();
            $table->unsignedInteger('carton_size')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropUnique(['barcode']);
            $table->dropColumn(['barcode', 'retail_unit', 'units_per_pack', 'net_weight_grams', 'carton_size']);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn(['ingredients', 'allergens', 'nutrition_facts', 'shelf_life', 'origin_country_code', 'storage_instructions']);
        });
    }
};
