<?php

namespace App\Http\Middleware;

use Illuminate\Auth\Middleware\Authenticate;
use Illuminate\Http\Request;

class AuthenticateCommerceAdmin extends Authenticate
{
    protected function redirectTo(Request $request): string
    {
        return route('admin.login');
    }
}
