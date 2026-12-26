<?php

namespace App\Providers;

use App\Notifications\PushTransport;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\CurlHandler;
use GuzzleHttp\HandlerStack;
use NotificationChannels\WebPush\WebPushServiceProvider as PackageServiceProvider;
use Psr\Http\Client\ClientInterface;

class WebPushServiceProvider extends PackageServiceProvider
{
    /** @param array<mixed> $options */
    protected function webPushClient(array $options): ClientInterface
    {
        $handler = HandlerStack::create(new CurlHandler);
        $handler->push($this->app->make(PushTransport::class));

        return new Client([...$options, 'handler' => $handler, 'timeout' => 30, 'connect_timeout' => 5, 'allow_redirects' => false]);
    }
}
