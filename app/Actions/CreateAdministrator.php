<?php

namespace App\Actions;

use App\Models\Admin;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class CreateAdministrator
{
    public function identity(mixed $name, mixed $email): array
    {
        return Validator::make([
            'name' => is_string($name) ? trim($name) : $name,
            'email' => is_string($email) ? Str::lower(trim($email)) : $email,
        ], [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:admins,email'],
        ])->validate();
    }

    public function create(array $identity, mixed $password, mixed $confirmation): Admin
    {
        $credentials = Validator::make([
            'password' => $password,
            'password_confirmation' => $confirmation,
        ], [
            'password' => ['bail', 'required', 'string', 'confirmed', Password::min(12), function ($attribute, $value, $fail): void {
                if (str_contains($value, "\0") || (config('hashing.driver') === 'bcrypt' && strlen($value) > 72)) {
                    $fail('Use a password that fits within 72 bytes and contains no null bytes.');
                }
            }],
        ])->validate();

        try {
            return Admin::create([...$identity, ...$credentials]);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'An admin with this email already exists.']);
        }
    }
}
