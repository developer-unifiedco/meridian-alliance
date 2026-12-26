<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use PDOException;

class CheckChatbotPostgres extends Command
{
    protected $signature = 'chatbot:check-postgres';

    protected $description = 'Check PostgreSQL extension availability and index support for the chatbot';

    public function handle(): int
    {
        $connection = DB::connection();

        if ($connection->getDriverName() !== 'pgsql') {
            $this->error('The configured database must use PostgreSQL.');

            return self::FAILURE;
        }

        try {
            $extensions = $connection->selectFromWriteConnection(<<<'SQL'
                SELECT required.name, available.default_version, installed.extversion AS installed_version,
                       namespace.nspname AS installed_schema,
                       EXISTS (
                           SELECT 1
                           FROM pg_catalog.pg_opclass AS operator_class
                           JOIN pg_catalog.pg_am AS method ON method.oid = operator_class.opcmethod
                           WHERE method.amname = required.index_method
                             AND operator_class.opcname = required.operator_class
                             AND operator_class.opcnamespace = installed.extnamespace
                             AND pg_catalog.pg_opclass_is_visible(operator_class.oid)
                       )::integer AS usable
                FROM (VALUES
                    ('vector', 'hnsw', 'vector_cosine_ops'),
                    ('pg_trgm', 'gin', 'gin_trgm_ops')
                ) AS required(name, index_method, operator_class)
                LEFT JOIN pg_catalog.pg_available_extensions AS available ON available.name = required.name
                LEFT JOIN pg_catalog.pg_extension AS installed ON installed.extname = required.name
                LEFT JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = installed.extnamespace
                SQL);
        } catch (PDOException) {
            $this->error('Could not check the configured PostgreSQL connection.');

            return self::FAILURE;
        }

        $ready = true;
        $rows = [];

        foreach ($extensions as $extension) {
            $usable = (int) $extension->usable === 1;
            $ready = $ready && $usable;
            $rows[] = [
                $extension->name,
                $extension->default_version ?? 'Unavailable',
                $extension->installed_version ?? 'Not installed',
                $extension->installed_schema ?? '—',
                $usable ? 'Ready' : 'Unavailable',
            ];
        }

        $this->table(['Extension', 'Available version', 'Installed version', 'Schema', 'Index support'], $rows);

        if (! $ready) {
            $this->error('Ask the database operator to enable the required extensions and make their index operator classes visible on the application search path.');

            return self::FAILURE;
        }

        $this->info('PostgreSQL supports the chatbot’s vector and trigram indexes.');

        return self::SUCCESS;
    }
}
