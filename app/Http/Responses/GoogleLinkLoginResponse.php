<?php

namespace App\Http\Responses;

use App\Support\CustomerGoogleLink;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\TwoFactorLoginResponse;

final class GoogleLinkLoginResponse implements LoginResponse, TwoFactorLoginResponse
{
    public function __construct(private readonly LoginResponse|TwoFactorLoginResponse $response) {}

    public function toResponse($request)
    {
        CustomerGoogleLink::complete($request, afterTwoFactorChallenge: $this->response instanceof TwoFactorLoginResponse);

        return $this->response->toResponse($request);
    }
}
