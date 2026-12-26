<?php

namespace App\Notifications;

use Closure;
use GuzzleHttp\Exception\RequestException;
use GuzzleHttp\Promise\PromiseInterface;
use Psr\Http\Message\RequestInterface;

class PushTransport
{
    /**
     * @param  callable(RequestInterface, array<string, mixed>): PromiseInterface  $next
     * @return Closure(RequestInterface, array<string, mixed>): PromiseInterface
     */
    public function __invoke(callable $next): Closure
    {
        return function (RequestInterface $request, array $options) use ($next): PromiseInterface {
            $uri = $request->getUri();
            if (! PushEndpoint::allowsUri($uri)) {
                throw new RequestException('Unsupported Web Push destination.', $request);
            }

            $host = $uri->getHost();
            $addresses = [];
            foreach ($this->addresses($host) as $address) {
                if (filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_GLOBAL_RANGE)
                    && (int) $address < 224) {
                    $addresses[] = $address;
                } elseif (filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6 | FILTER_FLAG_GLOBAL_RANGE)
                    && preg_match('/\A[23][0-9a-f]{3}:/i', $address) === 1) {
                    $addresses[] = '['.$address.']';
                }
            }

            if ($addresses === []) {
                throw new RequestException('Web Push host has no public address.', $request);
            }

            // cURL connects to the addresses we validated and still verifies TLS against the provider hostname.
            $options['curl'] = [CURLOPT_RESOLVE => [$host.':443:'.implode(',', array_unique($addresses))]];
            $options['allow_redirects'] = false;
            $options['proxy'] = '';
            $options['verify'] = true;

            return $next($request, $options);
        };
    }

    /** @return list<string> */
    protected function addresses(string $host): array
    {
        $addresses = [];
        foreach (@dns_get_record($host, DNS_A | DNS_AAAA) ?: [] as $record) {
            $address = $record['ip'] ?? $record['ipv6'] ?? null;
            if (is_string($address)) {
                $addresses[] = $address;
            }
        }

        return $addresses;
    }
}
