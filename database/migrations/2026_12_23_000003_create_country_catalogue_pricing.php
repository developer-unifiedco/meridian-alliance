<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_markets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->string('country_code', 2);
            $table->foreign('country_code')->references('code')->on('countries')->cascadeOnDelete();
            $table->boolean('is_active')->default(false);
            $table->unique(['product_id', 'country_code']);
        });

        Schema::create('variant_market_prices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_variant_id')->constrained()->cascadeOnDelete();
            $table->string('country_code', 2);
            $table->foreign('country_code')->references('code')->on('countries')->cascadeOnDelete();
            $table->decimal('regular_price', 10, 3);
            $table->decimal('offer_price', 10, 3)->nullable();
            $table->unique(['product_variant_id', 'country_code']);
        });

        // The previous storefront priced its live catalogue in QAR.
        $liveVariants = DB::table('product_variants')->join('products', 'products.id', '=', 'product_variants.product_id')
            ->where('products.is_active', true)->where('product_variants.is_active', true);

        DB::table('product_markets')->insertUsing(['product_id', 'country_code', 'is_active'],
            (clone $liveVariants)->select('product_variants.product_id')->selectRaw('?, true', ['QA'])->distinct());

        DB::table('variant_market_prices')->insertUsing(['product_variant_id', 'country_code', 'regular_price', 'offer_price'],
            $liveVariants->select('product_variants.id')->selectRaw('?,
                CASE WHEN compare_at_price > price THEN compare_at_price ELSE price END,
                CASE WHEN compare_at_price > price THEN price ELSE NULL END', ['QA']));
    }

    public function down(): void
    {
        Schema::dropIfExists('variant_market_prices');
        Schema::dropIfExists('product_markets');
    }
};
