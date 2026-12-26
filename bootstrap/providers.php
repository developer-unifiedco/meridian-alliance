<?php

use App\Providers\AppServiceProvider;
use App\Providers\FortifyServiceProvider;

return [
    AppServiceProvider::class,
    FortifyServiceProvider::class,
    \App\Providers\CommerceServiceProvider::class,
    \App\Providers\CommerceFortifyServiceProvider::class,
    \App\Providers\WebPushServiceProvider::class,
];
