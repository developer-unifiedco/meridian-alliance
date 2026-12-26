<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class PrepareRenderDatabase extends Command
{
    protected $signature = 'deploy:prepare-database';

    protected $description = 'Enable search extensions and migrate the Render database using a direct PostgreSQL connection';

    public function handle(): int
    {
        $database = DB::connection();
        if ($database->getDriverName() !== 'pgsql') {
            $this->error('Render requires a direct PostgreSQL database connection for migrations.');

            return self::FAILURE;
        }

        app('encrypter');

        // Keep overlapping deploys from enabling extensions or migrating the same schema simultaneously.
        $lock = 627164532;
        $database->select('SELECT pg_advisory_lock(?)', [$lock]);

        try {
            $database->unprepared(File::get(database_path('postgres-bootstrap.sql')));
            if ($this->call('chatbot:check-postgres') !== self::SUCCESS) {
                return self::FAILURE;
            }

            return $this->call('migrate', ['--force' => true]);
        } finally {
            $database->select('SELECT pg_advisory_unlock(?)', [$lock]);
        }
    }
}
