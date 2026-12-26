<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('countries', function (Blueprint $table) {
            $table->boolean('online_payment_enabled')->default(false);
            $table->boolean('cash_on_delivery_enabled')->default(false);
        });
        Schema::create('discount_codes', function (Blueprint $table) {
            $table->id();
            $table->string('country_code', 2);
            $table->foreign('country_code')->references('code')->on('countries')->cascadeOnDelete();
            $table->string('code', 32);
            $table->boolean('is_active')->default(true);
            $table->string('type', 8);
            $table->decimal('value', 9, 2);
            $table->decimal('minimum_subtotal', 9, 2)->nullable();
            $table->unique(['country_code', 'code']);
        });
        Schema::table('orders', function (Blueprint $table) {
            $table->string('discount_code', 32)->nullable();
            $table->decimal('discount_amount', 10, 3)->default(0);
        });
        Schema::table('transactions', function (Blueprint $table) {
            $table->string('provider_invoice_id', 100)->nullable();
            $table->index(['gateway', 'provider_invoice_id']);
            $table->index(['gateway', 'status', 'updated_at']);
        });
    }

    public function down(): void
    {
        if (DB::table('transactions')->whereNotNull('provider_invoice_id')->exists() || DB::table('discount_codes')->exists()
            || DB::table('orders')->whereNotNull('discount_code')->exists()) {
            throw new RuntimeException('Export the hosted payment and discount records before rolling back.');
        }
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropIndex(['gateway', 'provider_invoice_id']);
            $table->dropIndex(['gateway', 'status', 'updated_at']);
            $table->dropColumn('provider_invoice_id');
        });
        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn(['discount_code', 'discount_amount']));
        Schema::dropIfExists('discount_codes');
        Schema::table('countries', fn (Blueprint $table) => $table->dropColumn(['online_payment_enabled', 'cash_on_delivery_enabled']));
    }
};
