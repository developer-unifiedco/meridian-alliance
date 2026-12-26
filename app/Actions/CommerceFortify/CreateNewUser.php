<?php

namespace App\Actions\CommerceFortify;

use App\Concerns\Commerce\ProfileValidationRules;
use App\Models\User;
use App\Support\ShoppingCountry;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Contracts\CreatesNewUsers;

class CreateNewUser implements CreatesNewUsers
{
    use ProfileValidationRules;

    public const string EMAIL_ALREADY_REGISTERED = 'This email is already registered.';

    /**
     * Validate and create a newly registered user.
     *
     * @param  array<string, string>  $input
     */
    public function create(array $input): User
    {
        $data = Validator::make($input, [
            ...$this->profileRules(),
            'password' => ['required', 'string', Password::default()],
        ], [
            'email.unique' => self::EMAIL_ALREADY_REGISTERED,
        ])->validate();

        try {
            return User::query()->forceCreate([
                ...$data,
                'registration_country' => ShoppingCountry::fromRequest(request())->current?->code,
            ]);
        } catch (UniqueConstraintViolationException $exception) {
            if (! User::where('email', $data['email'])->exists()) {
                throw $exception;
            }

            throw ValidationException::withMessages(['email' => self::EMAIL_ALREADY_REGISTERED]);
        }
    }
}
