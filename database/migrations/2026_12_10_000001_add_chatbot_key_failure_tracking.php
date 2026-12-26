<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('chatbot_settings', function (Blueprint $table): void {
            $table->unsignedSmallInteger('key_auth_failures')->default(0);
            $table->timestamp('key_auth_window_started_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('chatbot_settings', function (Blueprint $table): void {
            $table->dropColumn(['key_auth_failures', 'key_auth_window_started_at']);
        });
    }
};
