<?php

namespace App\Console\Commands;

use App\Actions\CreateAdministrator;
use Illuminate\Console\Command;
use Illuminate\Validation\ValidationException;

class CreateAdmin extends Command
{
    protected $signature = 'admin:create {email? : Email address} {--name= : Display name}';

    protected $description = 'Create a new administrator with a password entered at the prompt';

    public function handle(CreateAdministrator $administrators): int
    {
        if (! $this->input->isInteractive()) {
            $this->error('Run this command in an interactive terminal.');

            return self::FAILURE;
        }

        try {
            $identity = $administrators->identity(
                $this->option('name') ?? $this->ask('Display name'),
                $this->argument('email') ?? $this->ask('Email address'),
            );
            $administrators->create(
                $identity, $this->secret('Password', false), $this->secret('Confirm password', false),
            );
        } catch (ValidationException $exception) {
            $this->error($exception->validator->errors()->first());

            return self::FAILURE;
        }

        $this->info('Administrator created. Sign in at /admin/login.');

        return self::SUCCESS;
    }
}
