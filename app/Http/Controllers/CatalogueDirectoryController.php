<?php

namespace App\Http\Controllers;

use App\Homepage\Catalogue;
use App\Seo\StorefrontSeo;
use App\Support\ShoppingCountry;
use App\Support\StorefrontLocale;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CatalogueDirectoryController extends Controller
{
    /** @param  'brands'|'categories'|'collections'  $source */
    public function __invoke(Request $request, string $source): Response
    {
        $query = Catalogue::query($source, market: ShoppingCountry::fromRequest($request));

        if ($source === 'categories') {
            $query->with('parent:id,name,name_ar,is_active');
        }

        $entries = $query->orderBy('sort_order')->orderBy('name')->orderBy('id')
            ->paginate(25)->through(fn ($record) => [
                ...Catalogue::card($source, $record),
                'caption' => match ($source) {
                    'collections' => $record->type === 'brand' ? 'Brand collection' : 'Product collection',
                    'categories' => $record->parent?->is_active ? StorefrontLocale::text($record->parent, 'name') : null,
                    default => null,
                },
                'hasCover' => (bool) $record->image,
            ]);

        abort_if($entries->currentPage() > $entries->lastPage(), 404);

        return Inertia::render('catalogue-directory', [
            'source' => $source, 'entries' => $entries,
            'head' => StorefrontSeo::directory($source, $entries->currentPage()),
        ]);
    }
}
