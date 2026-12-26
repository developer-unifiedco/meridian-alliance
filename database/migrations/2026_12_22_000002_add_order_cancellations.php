<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->text('cancellation_reason')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignId('cancelled_by_admin_id')->nullable()->constrained('admins')->nullOnDelete();
        });
        Schema::table('checkout_reservation_items', function (Blueprint $table) {
            $table->json('batch_allocations')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('checkout_reservation_items', function (Blueprint $table) {
            $table->dropColumn('batch_allocations');
        });
        Schema::table('orders', function (Blueprint $table) {
            $table->dropConstrainedForeignId('cancelled_by_admin_id');
            $table->dropColumn(['cancellation_reason', 'cancelled_at']);
        });
    }
};
