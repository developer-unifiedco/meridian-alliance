<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class GoogleOnlyCustomerSignIn
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_if(! in_array(config('auth.customer_mode'), ['local', 'both'], true) && $request->routeIs(
            'login.store',
            'register',
            'register.store',
            'password.request',
            'password.email',
            'password.reset',
            'password.update',
            'passkey.login*',
        ), 404);

        return $next($request);
    }
}
