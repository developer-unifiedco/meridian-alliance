<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('chatbot_knowledge', function (Blueprint $table): void {
            $table->unsignedBigInteger('revision')->default(1);
        });
        Schema::table('chat_messages', function (Blueprint $table): void {
            $table->json('knowledge_sources')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('chat_messages', function (Blueprint $table): void {
            $table->dropColumn('knowledge_sources');
        });
        Schema::table('chatbot_knowledge', function (Blueprint $table): void {
            $table->dropColumn('revision');
        });
    }
};
