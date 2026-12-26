<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', fn (Blueprint $table) => $table->boolean('cancelled_by_customer')->default(false));

        Schema::create('order_returns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->restrictOnDelete();
            $table->uuid('request_key');
            $table->string('status', 20)->index();
            $table->jsonb('items');
            $table->text('reason');
            $table->text('customer_message')->nullable();
            $table->foreignId('reviewed_by_admin_id')->nullable()->constrained('admins')->nullOnDelete();
            $table->foreignId('completed_by_admin_id')->nullable()->constrained('admins')->nullOnDelete();
            $table->foreignId('refund_transaction_id')->nullable()->unique()->constrained('transactions')->restrictOnDelete();
            $table->timestamps();
            $table->unique(['order_id', 'request_key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_returns');
        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn('cancelled_by_customer'));
    }
};
