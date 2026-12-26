<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('wholesale_variants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('wholesale_product_id')->constrained()->cascadeOnDelete();
            $table->string('sku', 64)->unique();
            $table->unsignedInteger('carton_size');
            $table->string('unit', 8);
            $table->unsignedInteger('net_weight_grams')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        DB::table('wholesale_variants')->insertUsing(
            ['wholesale_product_id', 'sku', 'carton_size', 'unit', 'net_weight_grams', 'created_at', 'updated_at'],
            DB::table('wholesale_products')->select('id', 'sku', 'carton_size', 'unit', 'net_weight_grams', 'created_at', 'updated_at'),
        );

        Schema::table('wholesale_products', function (Blueprint $table) {
            $table->dropUnique(['sku']);
            $table->dropColumn(['sku', 'carton_size', 'unit', 'net_weight_grams']);
        });
    }

    public function down(): void
    {
        Schema::table('wholesale_products', function (Blueprint $table) {
            $table->string('sku', 64)->nullable()->unique();
            $table->unsignedInteger('carton_size')->nullable();
            $table->string('unit', 8)->nullable();
            $table->unsignedInteger('net_weight_grams')->nullable();
        });

        DB::table('wholesale_products')->select('id', 'is_active')->eachById(function (object $product): void {
            $variant = DB::table('wholesale_variants')->where('wholesale_product_id', $product->id)
                ->orderByDesc('is_active')->orderBy('id')->first();
            DB::table('wholesale_products')->where('id', $product->id)->update([
                'sku' => $variant->sku ?? 'WHOLESALE-'.$product->id,
                'carton_size' => $variant->carton_size ?? 1,
                'unit' => $variant->unit ?? 'pack',
                'net_weight_grams' => $variant->net_weight_grams ?? null,
                'is_active' => $product->is_active && ($variant->is_active ?? false),
            ]);
        });

        Schema::table('wholesale_products', function (Blueprint $table) {
            $table->string('sku', 64)->nullable(false)->change();
            $table->unsignedInteger('carton_size')->nullable(false)->change();
            $table->string('unit', 8)->nullable(false)->change();
        });
        Schema::dropIfExists('wholesale_variants');
    }
};
