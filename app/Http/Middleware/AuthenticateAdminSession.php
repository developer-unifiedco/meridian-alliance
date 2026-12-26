<?php

namespace App\Http\Middleware;

use Illuminate\Session\Middleware\AuthenticateSession;

final class AuthenticateAdminSession extends AuthenticateSession
{
    protected function redirectTo($request): string
    {
        return route('admin.login');
    }
}
