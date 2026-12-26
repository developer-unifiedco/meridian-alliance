<?php

namespace App\Notifications;

use Base64Url\Base64Url;
use GuzzleHttp\Psr7\Uri;
use InvalidArgumentException;
use Psr\Http\Message\UriInterface;

final class PushEndpoint
{
    public static function canonical(string $endpoint): ?string
    {
        if (! filter_var($endpoint, FILTER_VALIDATE_URL) || str_contains($endpoint, '\\')) {
            return null;
        }

        try {
            $uri = new Uri($endpoint);

            return self::allowsUri($uri) ? (string) $uri : null;
        } catch (InvalidArgumentException) {
            return null;
        }
    }

    public static function allowsUri(UriInterface $uri): bool
    {
        $host = $uri->getHost();

        return $uri->getScheme() === 'https'
            && in_array($uri->getPort(), [null, 443], true)
            && $uri->getUserInfo() === ''
            && $uri->getFragment() === ''
            && ($host === 'fcm.googleapis.com' || preg_match(
                '/\A(?:[a-z0-9-]+\.)+(?:push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)\z/D',
                $host,
            ) === 1);
    }

    public static function validKey(string $value, int $length): bool
    {
        if (preg_match('/\A[A-Za-z0-9_-]+\z/D', $value) !== 1) {
            return false;
        }

        $bytes = base64_decode(strtr($value, '-_', '+/'), strict: true);

        return $bytes !== false
            && strlen($bytes) === $length
            && Base64Url::encode($bytes) === $value
            && ($length !== 65 || self::isP256Point($bytes));
    }

    private static function isP256Point(string $bytes): bool
    {
        if ($bytes[0] !== "\x04") {
            return false;
        }

        // DER SubjectPublicKeyInfo for an uncompressed prime256v1 point.
        $der = "\x30\x59\x30\x13\x06\x07\x2a\x86\x48\xce\x3d\x02\x01\x06\x08\x2a\x86\x48\xce\x3d\x03\x01\x07\x03\x42\x00".$bytes;
        $pem = "-----BEGIN PUBLIC KEY-----\n".base64_encode($der)."\n-----END PUBLIC KEY-----\n";

        return openssl_pkey_get_public($pem) !== false;
    }
}
