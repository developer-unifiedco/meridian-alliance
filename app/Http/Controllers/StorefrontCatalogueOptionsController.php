<?php

namespace App\Http\Controllers;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Product;
use App\Support\ShoppingCountry;
use App\Support\StorefrontLocale;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StorefrontCatalogueOptionsController
{
    public function __invoke(Request $request, string $source): JsonResponse
    {
        $request->validate([
            'q' => 'nullable|string|max:200',
            'page' => 'sometimes|integer|min:1|max:1000000',
            'per_page' => 'sometimes|integer|min:1|max:25',
        ]);

        $model = match ($source) {
            'products' => Product::class,
            'categories' => Category::class,
            'brands' => Brand::class,
            'collections' => Collection::class,
        };
        $query = $model::query()->where('is_active', true);
        $countryCode = ShoppingCountry::fromRequest($request)->current?->code;
        $search = $request->string('q')->toString();
        if ($source === 'products') {
            $query->listedIn($countryCode)->catalogueSearch($search, $countryCode);
        }
        if ($source === 'categories') {
            $query->with('parent:id,name,name_ar');
        }

        foreach ($source === 'products' ? [] : (preg_split('/\s+/u', trim($search), -1, PREG_SPLIT_NO_EMPTY) ?: []) as $term) {
            $like = "%{$term}%";
            $query->where(function (Builder $match) use ($source, $like) {
                $match->whereLike('name', $like)->orWhereLike('name_ar', $like);
                if ($source === 'categories') {
                    $match->orWhereHas('parent', fn ($parent) => $parent->whereLike('name', $like)->orWhereLike('name_ar', $like));
                }
            });
        }

        $page = $query->orderBy('name')->orderBy('id')->simplePaginate($request->integer('per_page', 25));

        return response()->json([
            'items' => $page->getCollection()->map(fn ($record) => [
                'value' => $source === 'collections' ? $record->slug : (string) $record->id,
                'label' => $source === 'categories' && $record->parent
                    ? StorefrontLocale::text($record->parent, 'name').' › '.StorefrontLocale::text($record, 'name')
                    : StorefrontLocale::text($record, 'name'),
                ...($request->routeIs('admin.page-destinations') ? ['href' => $source === 'products'
                    ? route('products.show', ['id' => $record->id], false)
                    : route('discover', ['source' => $source, 'id' => $record->id], false)] : []),
            ]),
            'hasMore' => $page->hasMorePages(),
        ]);
    }
}
