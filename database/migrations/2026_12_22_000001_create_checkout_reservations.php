<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('checkout_reservations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('token', 30)->unique();
            $table->string('status', 20);
            $table->timestamp('expires_at');
            $table->timestamp('payment_due_at')->nullable();
            $table->timestamp('verified_at')->nullable();
            $table->timestamps();
            $table->index(['status', 'expires_at']);
            $table->index(['status', 'payment_due_at']);
        });

        Schema::create('checkout_reservation_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('checkout_reservation_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_variant_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedInteger('quantity');
            $table->unique(['checkout_reservation_id', 'product_variant_id']);
            $table->index('product_variant_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('checkout_reservation_items');
        Schema::dropIfExists('checkout_reservations');
    }
};
