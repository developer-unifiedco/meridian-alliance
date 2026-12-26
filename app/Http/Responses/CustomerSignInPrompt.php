<?php

namespace App\Http\Responses;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;

class CustomerSignInPrompt
{
    public static function rememberStorefrontPage(Request $request, bool $replace = false): void
    {
        $session = $request->session();
        $current = $session->get('url.intended');
        $hasProtectedDestination = $current && $current !== $session->get('customer_sign_in.storefront_intended');
        if ($hasProtectedDestination && ! $replace) {
            return;
        }

        $referer = $request->headers->get('referer') ?? ($current === null ? $session->previousUrl() : null);
        $previous = self::sameOriginPath($request, $referer);
        $path = $previous === null ? null : parse_url($previous, PHP_URL_PATH);
        if (self::isStorefrontPage($path)) {
            $current = $previous;
        } elseif ($hasProtectedDestination) {
            return;
        }

        $current ??= route('products', absolute: false);
        $session->put(['url.intended' => $current, 'customer_sign_in.storefront_intended' => $current]);
    }

    public static function intendedPath(Request $request): ?string
    {
        return self::sameOriginPath($request, $request->session()->get('url.intended'));
    }

    private static function isStorefrontPage(string|false|null $path): bool
    {
        $path = is_string($path) ? (rtrim($path, '/') ?: '/') : $path;

        return in_array($path, ['/', '/shop', '/products', '/discover', '/categories', '/brands', '/collections', '/checkout', '/wholesale'], true)
            || (is_string($path) && preg_match('~\A/(?:products/MA-[A-Z0-9]+(?:-[A-Z0-9]+)*|discover/(?:products|categories|brands|collections)/[0-9]+)/?\z~D', $path));
    }

    private static function sameOriginPath(Request $request, ?string $url): ?string
    {
        $origin = $request->getSchemeAndHttpHost();
        if ($url === $origin) {
            return '/';
        }

        if ($url !== null && str_starts_with($url, $origin.'/')) {
            $url = substr($url, strlen($origin));
        }

        if ($url === null || strlen($url) > 2048 || ! str_starts_with($url, '/') || str_starts_with($url, '//')
            || preg_match('~[\x00-\x20\x7F]|\\\\~', $url)) {
            return null;
        }

        return $url;
    }

    public static function forCheckout(Request $request): RedirectResponse
    {
        $previous = url()->previous();
        $path = parse_url($previous, PHP_URL_PATH);
        $storefrontPage = in_array($path, ['/shop', '/products', '/categories', '/collections', '/brands', '/checkout'], true)
            || (is_string($path) && preg_match('~^/discover/(products|categories|brands|collections)/[0-9]+$~D', $path));

        $request->session()->forget('customer_sign_in.storefront_intended');
        $request->session()->put([
            'url.intended' => route('checkout.show'),
            'customer_sign_in.return_to' => $storefrontPage && str_starts_with($previous, $request->getSchemeAndHttpHost().'/')
                ? $previous
                : route('products'),
        ]);

        return self::show($request);
    }

    public static function show(Request $request, ?string $error = null): RedirectResponse
    {
        if (in_array(config('auth.customer_mode'), ['local', 'both'], true)) {
            return to_route('login', status: 303)->with('googleSignInError', $error);
        }

        $checkout = $request->session()->get('url.intended') === route('checkout.show');
        Inertia::flash('customerSignIn', [
            'checkout' => $checkout,
            'error' => $error,
        ]);

        $destination = $checkout ? $request->session()->get('customer_sign_in.return_to', route('products')) : route('products');

        return redirect()->to($destination, 303);
    }
}
