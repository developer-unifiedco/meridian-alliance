<?php

namespace App\Http\Responses;

use Laravel\Fortify\Contracts\RegisterResponse;
use Laravel\Fortify\Fortify;

final class CustomerRegistered implements RegisterResponse
{
    public function toResponse($request)
    {
        return $request->wantsJson()
            ? response()->json('', 201)
            : redirect()->intended(Fortify::redirects('register'));
    }
}
