<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('collections', function (Blueprint $table) {
            $table->enum('type', ['product', 'brand'])->default('product');
            $table->unique(['id', 'type']);
        });

        Schema::table('collection_products', function (Blueprint $table) {
            $table->enum('collection_type', ['product'])->default('product');
            $table->foreign(['collection_id', 'collection_type'])
                ->references(['id', 'type'])->on('collections')->cascadeOnDelete();
        });

        Schema::create('collection_brands', function (Blueprint $table) {
            $table->id();
            $table->foreignId('collection_id');
            $table->enum('collection_type', ['brand'])->default('brand');
            $table->foreign(['collection_id', 'collection_type'])
                ->references(['id', 'type'])->on('collections')->cascadeOnDelete();
            $table->foreignId('brand_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->unique(['collection_id', 'brand_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('collection_brands');
        Schema::table('collection_products', function (Blueprint $table) {
            $table->dropForeign(['collection_id', 'collection_type']);
            $table->dropColumn('collection_type');
        });
        Schema::table('collections', function (Blueprint $table) {
            $table->dropUnique(['id', 'type']);
            $table->dropColumn('type');
        });
    }
};
