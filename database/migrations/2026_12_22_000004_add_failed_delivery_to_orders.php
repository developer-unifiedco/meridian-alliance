<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->text('delivery_failure_reason')->nullable();
            $table->timestamp('delivery_failed_at')->nullable();
            $table->foreignId('delivery_failed_by_admin_id')->nullable()->constrained('admins')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropConstrainedForeignId('delivery_failed_by_admin_id');
            $table->dropColumn(['delivery_failure_reason', 'delivery_failed_at']);
        });
    }
};
