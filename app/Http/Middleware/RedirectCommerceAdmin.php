<?php

namespace App\Http\Middleware;

use Illuminate\Auth\Middleware\RedirectIfAuthenticated;
use Illuminate\Http\Request;

class RedirectCommerceAdmin extends RedirectIfAuthenticated
{
    protected function redirectTo(Request $request): string
    {
        return route('admin.dashboard');
    }
}
