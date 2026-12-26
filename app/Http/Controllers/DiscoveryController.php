<?php

namespace App\Http\Controllers;

use App\Homepage\Catalogue;
use App\Inventory\RetailAvailability;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Product;
use App\Seo\StorefrontSeo;
use App\Support\ShoppingCountry;
use App\Support\StorefrontLocale;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DiscoveryController extends Controller
{
    public function __invoke(Request $request, string $source, int $id): Response
    {
        $market = ShoppingCountry::fromRequest($request);
        $record = Catalogue::query($source, market: $market)->findOrFail($id);
        $brand = $source !== 'brands' && $request->filled('brand')
            ? Catalogue::query('brands', market: $market)->findOrFail($request->integer('brand'))
            : null;
        $memberSource = $source === 'collections' && $record->type === 'brand' ? 'brands' : 'products';
        $query = Catalogue::query($memberSource, market: $market);
        $members = match ($source) {
            'categories' => $this->withinCategory($query, $id),
            'brands' => $query->where('brand_id', $id),
            'collections' => $query->join('collection_'.$memberSource.' as members', 'members.'.($memberSource === 'brands' ? 'brand_id' : 'product_id'), '=', $memberSource.'.id')
                ->where('members.collection_id', $id),
        };

        if ($brand) {
            $members->where($memberSource === 'brands' ? 'brands.id' : 'products.brand_id', $brand->id);
        }

        $sort = $request->query('sort');
        $sort = $memberSource === 'products' && in_array($sort, ['az', 'za'], true) ? $sort : null;
        $related = $source === 'brands' ? $this->brandFilters($id, $market, $sort) : ['categories' => [], 'collections' => []];
        $category = collect($related['categories'])->firstWhere('value', '===', $request->query('category'))['value'] ?? null;
        $collection = $category === null
            ? (collect($related['collections'])->firstWhere('value', '===', $request->query('collection'))['value'] ?? null)
            : null;

        if ($category !== null) {
            $this->withinCategory($members, (int) $category);
        }
        if ($collection !== null) {
            $members->whereHas('collections', fn (Builder $query) => $query->whereKey($collection));
        }

        if ($sort !== null) {
            $members->orderByCatalogueName($sort);
        } else {
            if ($source === 'collections') {
                $members->orderBy('members.sort_order');
            }
            $members->orderBy($memberSource.'.name');
        }

        $filters = ['category' => $category, 'collection' => $collection, 'sort' => $sort];
        $listingParameters = array_filter(['brand' => $brand?->id, ...$filters]);
        $page = $members->orderBy($memberSource.'.id')->paginate(24)->appends($listingParameters);
        abort_if($page->currentPage() > $page->lastPage(), 404);
        if ($memberSource === 'products') {
            RetailAvailability::loadForCards($page->getCollection(), $market->current);
        }
        $page->through(fn ($item) => Catalogue::card($memberSource, $item));
        $card = Catalogue::card($source, $record);

        return Inertia::render('discover', [
            'source' => $source,
            'memberSource' => $memberSource,
            'record' => [...$card, 'slug' => $record->slug],
            'head' => StorefrontSeo::discovery($source, $card, $page->currentPage(), filtered: $listingParameters !== []),
            'language' => StorefrontLocale::language(),
            'description' => StorefrontLocale::text($record, 'description'),
            'members' => $page,
            'brand' => $brand ? Catalogue::card('brands', $brand) : null,
            'related' => $related,
            'filters' => $filters,
        ]);
    }

    private function withinCategory(Builder $products, int $id): Builder
    {
        $children = Category::query()->where('parent_id', $id)->where('is_active', true)->select('id');

        return $products->where(fn (Builder $matches) => $matches
            ->where('products.category_id', $id)->orWhereIn('products.category_id', $children));
    }

    private function brandFilters(int $id, ShoppingCountry $market, ?string $sort): array
    {
        $href = fn (array $filter) => route('discover', [
            'source' => 'brands', 'id' => $id, ...$filter, ...($sort ? ['sort' => $sort] : []),
        ], false);
        $query = Product::query()->listedIn($market->current?->code)->where('products.brand_id', $id);
        $assigned = Category::query()->where('is_active', true)
            ->whereIn('id', (clone $query)->select('products.category_id'));
        $categories = Category::query()->where('is_active', true)
            ->where(fn (Builder $matches) => $matches
                ->whereIn('categories.id', (clone $assigned)->select('id'))
                ->orWhereIn('categories.id', $assigned->select('parent_id')))
            ->orderBy('sort_order')->orderBy('name')->orderBy('id')->get(['id', 'name', 'name_ar', 'parent_id'])
            ->map(fn (Category $category) => [
                'value' => (string) $category->id,
                'label' => StorefrontLocale::text($category, 'name', ''),
                'parentId' => $category->parent_id ? (string) $category->parent_id : null,
                'href' => $href(['category' => $category->id]),
            ]);

        $collections = Collection::query()->where('is_active', true)->where('type', 'product')
            ->whereHas('products', fn (Builder $members) => $members->whereIn('products.id', $query->select('products.id')))
            ->orderBy('sort_order')->orderBy('name')->orderBy('id')->get(['id', 'name', 'name_ar'])
            ->map(fn (Collection $collection) => [
                'value' => (string) $collection->id,
                'label' => StorefrontLocale::text($collection, 'name', ''),
                'href' => $href(['collection' => $collection->id]),
            ]);

        return ['categories' => $categories, 'collections' => $collections];
    }
}
