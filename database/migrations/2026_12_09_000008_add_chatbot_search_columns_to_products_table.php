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

        Schema::table('products', function (Blueprint $table) use ($usesPostgres): void {
            $table->text('use_cases')->nullable();
            $table->text('search_aliases')->nullable();

            if ($usesPostgres) {
                $table->vector('embedding', 768)->nullable();
                $table->tsvector('search_tsv')->nullable();
            } else {
                $table->text('embedding')->nullable();
                $table->text('search_tsv')->nullable();
            }

            $table->char('embedding_hash', 64)->nullable();
            $table->timestamp('embedded_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->dropColumn([
                'use_cases',
                'search_aliases',
                'embedding',
                'search_tsv',
                'embedding_hash',
                'embedded_at',
            ]);
        });
    }
};
