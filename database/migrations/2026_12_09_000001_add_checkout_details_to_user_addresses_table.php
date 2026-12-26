<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_addresses', function (Blueprint $table) {
            $table->string('address_line', 200)->nullable();
            $table->string('landmark', 120)->nullable();
            $table->string('recipient_name', 150)->nullable();
            $table->string('phone', 32)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('user_addresses', function (Blueprint $table) {
            $table->dropColumn(['address_line', 'landmark', 'recipient_name', 'phone']);
        });
    }
};
