<?php

use App\Wholesale\WholesaleCatalogueImport;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('wholesale_products', function (Blueprint $table) {
            $table->id();
            $table->string('sku', 64)->unique();
            $table->string('name', 255);
            $table->string('name_ar', 255)->nullable();
            $table->string('brand', 120);
            $table->string('brand_ar', 120)->nullable();
            $table->string('category', 120);
            $table->string('category_ar', 120)->nullable();
            $table->text('description')->nullable();
            $table->text('description_ar')->nullable();
            $table->unsignedInteger('carton_size');
            $table->string('unit', 8);
            $table->unsignedInteger('net_weight_grams')->nullable();
            $table->string('image', 500)->nullable();
            $table->json('food_information')->nullable();
            $table->boolean('is_active')->default(false)->index();
            $table->timestamps();
        });

        WholesaleCatalogueImport::fromRetail(legacy: true);
    }

    public function down(): void
    {
        Schema::dropIfExists('wholesale_products');
    }
};
