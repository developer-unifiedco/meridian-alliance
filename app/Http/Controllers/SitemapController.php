<?php

namespace App\Http\Controllers;

use App\Homepage\Catalogue;
use App\Models\Product;
use App\Seo\StorefrontSeo;
use App\Support\ShoppingCountry;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class SitemapController extends Controller
{
    private const PAGE_SIZE = 5000;

    public function robots(): Response
    {
        return response("User-agent: *\nAllow: /\n\nSitemap: ".StorefrontSeo::url('/sitemap.xml')."\n", 200, ['Content-Type' => 'text/plain; charset=UTF-8']);
    }

    public function index(): Response
    {
        $paths = ['/sitemaps/pages/1.xml'];
        foreach (Catalogue::SOURCES as $source) {
            $count = $this->records($source)->count();
            for ($page = 1; ($page - 1) * self::PAGE_SIZE < $count; $page++) {
                $paths[] = "/sitemaps/{$source}/{$page}.xml";
            }
        }

        return $this->xml($paths, true);
    }

    public function show(string $source, string $page): Response
    {
        abort_unless(preg_match('/^[1-9][0-9]{0,8}$/D', $page) === 1, 404);
        if ($source === 'pages') {
            abort_unless($page === '1', 404);

            return $this->xml(['/', '/products', '/wholesale', ...array_map(fn ($directory) => '/'.$directory, Catalogue::DIRECTORIES)]);
        }

        $ids = $this->records($source)->orderBy('id')
            ->forPage((int) $page, self::PAGE_SIZE)->pluck('id');
        abort_if($ids->isEmpty(), 404);

        return $this->xml($ids->map(fn ($id) => "/discover/{$source}/{$id}")->all());
    }

    private function records(string $source): Builder
    {
        if ($source === 'products') {
            $country = ShoppingCountry::fromRequest(Request::create('/'))->current;

            return Product::query()->listedIn($country?->code)->toBase();
        }

        return DB::table($source)->where('is_active', true);
    }

    /** @param  array<int, string>  $paths */
    private function xml(array $paths, bool $index = false): Response
    {
        return response()->view('commerce.seo.sitemap', [
            'urls' => array_map(StorefrontSeo::url(...), $paths),
            'index' => $index,
        ], 200, ['Content-Type' => 'application/xml; charset=UTF-8']);
    }
}
