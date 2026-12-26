<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $usesPostgres = DB::connection()->getDriverName() === 'pgsql';

        if ($usesPostgres && DB::scalar("SELECT to_regtype('vector')::text", [], false) === null) {
            throw new RuntimeException('Enable the PostgreSQL vector extension before migrating. Run php artisan chatbot:check-postgres for details.');
        }

        // The primary key and check constraint enforce a singleton on PostgreSQL and SQLite.
        DB::statement(<<<'SQL'
            CREATE TABLE chatbot_settings (
                id SMALLINT NOT NULL DEFAULT 1 PRIMARY KEY CHECK (id = 1),
                enabled BOOLEAN NOT NULL DEFAULT FALSE,
                api_key TEXT NULL,
                chat_model VARCHAR(255) NULL,
                embedding_model VARCHAR(255) NULL,
                greeting TEXT NULL,
                key_validated_at TIMESTAMP NULL,
                daily_message_cap INTEGER NULL CHECK (daily_message_cap >= 0),
                created_at TIMESTAMP NULL,
                updated_at TIMESTAMP NULL
            )
            SQL);

        DB::table('chatbot_settings')->insert([
            'id' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        Schema::create('chatbot_knowledge', function (Blueprint $table) use ($usesPostgres): void {
            $table->id();
            $table->string('title');
            $table->text('content');
            $table->boolean('is_active')->default(true);

            if ($usesPostgres) {
                $table->vector('embedding', 768)->nullable();
            } else {
                $table->text('embedding')->nullable();
            }

            $table->timestamps();
        });

        Schema::create('chat_sessions', function (Blueprint $table): void {
            $table->uuid('uuid')->primary();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->char('ip_hash', 64);
            $table->timestamps();
            $table->index('user_id');
        });

        Schema::create('chat_messages', function (Blueprint $table): void {
            $table->id();
            $table->foreignUuid('session_id')->constrained('chat_sessions', 'uuid')->cascadeOnDelete();
            $table->string('role', 24);
            $table->text('content');
            $table->json('product_ids')->nullable();
            $table->unsignedInteger('token_count')->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
            $table->index(['session_id', 'id']);
        });

        Schema::create('chatbot_unmatched_queries', function (Blueprint $table): void {
            $table->id();
            $table->text('query');
            $table->double('top_score')->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('chatbot_unmatched_queries');
        Schema::dropIfExists('chat_messages');
        Schema::dropIfExists('chat_sessions');
        Schema::dropIfExists('chatbot_knowledge');
        Schema::dropIfExists('chatbot_settings');
    }
};
