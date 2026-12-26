<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('site_settings', function (Blueprint $table) {
            $table->boolean('tax_enabled')->default(false);
            $table->string('tax_name', 80)->nullable();
            $table->string('tax_purpose', 240)->nullable();
            $table->decimal('tax_rate', 5, 2)->nullable();
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->string('tax_name', 80)->nullable();
            $table->string('tax_purpose', 240)->nullable();
            $table->decimal('tax_rate', 5, 2)->nullable();
            $table->decimal('tax_amount', 10, 3)->default(0);
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn(['tax_name', 'tax_purpose', 'tax_rate', 'tax_amount']);
        });
        Schema::table('site_settings', function (Blueprint $table) {
            $table->dropColumn(['tax_enabled', 'tax_name', 'tax_purpose', 'tax_rate']);
        });
    }
};
