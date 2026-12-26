<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('wholesale_products', function (Blueprint $table) {
            $table->string('image_mode', 8)->default('shared');
        });

        Schema::create('wholesale_product_attachments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('wholesale_product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('wholesale_variant_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('path', 500);
            $table->index(['wholesale_product_id', 'wholesale_variant_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('wholesale_product_attachments');

        Schema::table('wholesale_products', function (Blueprint $table) {
            $table->dropColumn('image_mode');
        });
    }
};
