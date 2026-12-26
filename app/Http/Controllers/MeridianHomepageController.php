<?php

namespace App\Http\Controllers;

use App\Seo\StorefrontSeo;
use App\Support\StorefrontLocale;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

class MeridianHomepageController extends Controller
{
    public function __invoke(Request $request): Response
    {
        if ($request->headers->has('X-Inertia')) {
            return Inertia::location($request->fullUrl());
        }

        $headers = [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-cache',
        ];

        $devUrl = config('app.meridian_homepage_dev_url');
        $arabic = StorefrontLocale::language() === 'ar';
        $listing = $request->routeIs('products');
        $filtered = $request->anyFilled(['q', 'collection', 'category', 'brand', 'sort']);
        $pageNumber = min(1000000, max(1, $request->integer('page', 1)));

        if (app()->isLocal() && is_string($devUrl) && $devUrl !== '') {
            try {
                $page = Http::withoutRedirecting()->connectTimeout(0.25)->timeout(1)->get($devUrl);

                if ($page->successful()) {
                    return response($this->preparePage($page->body(), $arabic, $listing, $filtered, $pageNumber), headers: $headers);
                }
            } catch (ConnectionException) {
                // The Vite server only runs while watching the storefront.
            }
        }

        $entry = public_path('meridian-build/index.html');

        return $arabic || $listing
            ? response($this->preparePage(file_get_contents($entry), $arabic, $listing, $filtered, $pageNumber), headers: $headers)
            : response()->file($entry, $headers);
    }

    private function preparePage(string $html, bool $arabic, bool $listing, bool $filtered, int $page): string
    {
        if ($arabic) {
            $html = str_replace('<html lang="en"', '<html lang="ar" dir="rtl"', $html);
        }
        if ($listing) {
            $html = preg_replace('~<title>[^<]*</title>|<meta (?:name="description"|property="og:[^"]+")[^>]*>~', '', $html);
            $html = str_replace('</head>', implode("\n", StorefrontSeo::listing($filtered, $page))."\n</head>", $html);
        }

        return $html;
    }
}
