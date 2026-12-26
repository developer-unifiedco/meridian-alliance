<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['product_variants', 'wholesale_variants'] as $variants) {
            Schema::table($variants, function (Blueprint $table): void {
                $table->string('qr_code_filename')->nullable();
            });
        }
    }

    public function down(): void
    {
        foreach (['product_variants', 'wholesale_variants'] as $variants) {
            Schema::table($variants, function (Blueprint $table): void {
                $table->dropColumn('qr_code_filename');
            });
        }
    }
};
