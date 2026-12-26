<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const PRODUCT_TEXT = ['description', 'flavour', 'ingredients', 'allergens', 'nutrition_facts', 'shelf_life', 'origin', 'storage_instructions', 'use_cases', 'search_aliases', 'badge'];

    public function up(): void
    {
        foreach (['brands', 'categories', 'collections'] as $name) {
            Schema::table($name, function (Blueprint $table) use ($name): void {
                $table->string('name_ar', 200)->nullable();
                $table->text('description_ar')->nullable();
                if ($name !== 'collections') {
                    $table->text('description')->nullable();
                }
            });
        }
        Schema::table('products', function (Blueprint $table): void {
            $table->string('name_ar', 200)->nullable();
            foreach (self::PRODUCT_TEXT as $field) {
                $table->text($field.'_ar')->nullable();
            }
        });
        Schema::table('product_variants', fn (Blueprint $table) => $table->string('name_ar', 150)->nullable());
        Schema::create('storefront_copy', function (Blueprint $table): void {
            $table->string('key', 64)->primary();
            $table->text('english')->nullable();
            $table->text('arabic')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('storefront_copy');
        Schema::table('product_variants', fn (Blueprint $table) => $table->dropColumn('name_ar'));
        Schema::table('products', fn (Blueprint $table) => $table->dropColumn(['name_ar', ...array_map(fn ($field) => $field.'_ar', self::PRODUCT_TEXT)]));
        foreach (['brands', 'categories', 'collections'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn($name === 'collections'
                ? ['name_ar', 'description_ar'] : ['name_ar', 'description_ar', 'description']));
        }
    }
};
