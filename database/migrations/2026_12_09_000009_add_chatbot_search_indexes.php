<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return;
        }

        DB::statement(<<<'SQL'
            UPDATE products
            SET search_tsv = to_tsvector('pg_catalog.simple', concat_ws(' ', name, description, use_cases, search_aliases))
            WHERE search_tsv IS NULL
            SQL);

        DB::statement(
            'CREATE INDEX products_embedding_hnsw ON products USING hnsw (embedding vector_cosine_ops)',
        );

        DB::statement(
            'CREATE INDEX chatbot_knowledge_embedding_hnsw ON chatbot_knowledge USING hnsw (embedding vector_cosine_ops)',
        );

        DB::statement('CREATE INDEX products_search_tsv_gin ON products USING gin (search_tsv)');

        DB::statement(<<<'SQL'
            CREATE INDEX products_name_aliases_trgm_gin
            ON products USING gin ((name || ' ' || coalesce(search_aliases, '')) gin_trgm_ops)
            SQL);
    }

    public function down(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return;
        }

        DB::statement('DROP INDEX IF EXISTS products_name_aliases_trgm_gin');
        DB::statement('DROP INDEX IF EXISTS products_search_tsv_gin');
        DB::statement('DROP INDEX IF EXISTS chatbot_knowledge_embedding_hnsw');
        DB::statement('DROP INDEX IF EXISTS products_embedding_hnsw');
    }
};
