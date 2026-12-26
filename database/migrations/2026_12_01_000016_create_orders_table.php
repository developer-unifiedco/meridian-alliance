<?php

use App\Constants\OrderStatus;
use App\Constants\PaymentStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->string('order_number', 40)->unique();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->foreignId('user_address_id')->nullable()->constrained()->nullOnDelete();
            $table->jsonb('shipping_address');
            $table->tinyInteger('status')->default(OrderStatus::PENDING)->index();
            $table->tinyInteger('payment_status')->default(PaymentStatus::UNPAID)->index();
            $table->decimal('subtotal', 10, 3);
            $table->decimal('shipping_amount', 10, 3)->default(0);
            $table->decimal('total_amount', 10, 3);
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('orders');
    }
};
