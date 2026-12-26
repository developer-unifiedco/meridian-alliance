<?php

namespace App\Http\Controllers;

use App\Homepage\Catalogue;
use App\Inventory\RetailAvailability;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Support\ShoppingCountry;
use App\Support\StorefrontLocale;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection as ModelCollection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StorefrontShopController
{
    private const PER_PAGE = 24;

    private const CATEGORY_ALIASES = [
        'milk-candies' => ['candies'],
        'fruit-jellies' => ['jellies'],
        'pralines' => ['pralines', 'mini-desserts', 'assorted'],
        'parkur-mini' => ['snack-bars'],
        'chocolate-and-snacks' => ['chocolates'],
    ];

    public function __invoke(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => 'nullable|string|max:200',
            'brand' => 'nullable|string|max:255',
            'category' => 'nullable|string|max:255',
            'collection' => 'nullable|string|max:255',
            'sort' => 'nullable|in:az,za',
            'page' => 'nullable|integer|min:1|max:1000000',
            'saved' => 'sometimes|array',
            'saved.*' => 'string|max:255',
            'lang' => 'nullable|in:en,ar',
        ]);
        $market = ShoppingCountry::fromRequest($request);
        $country = $market->current?->code;
        $saved = $request->isMethod('POST');
        $query = Catalogue::query('products', market: $market, listedOnly: ! $saved)
            ->with('category.parent:id,name,name_ar')
            ->catalogueSearch($filters['q'] ?? '', $country, listedOnly: ! $saved);

        if ($saved) {
            $this->restrictToSaved($query, $filters['saved'] ?? []);
        }

        $brands = Brand::query()->where('is_active', true)->orderBy('sort_order')->orderBy('name')->orderBy('id')
            ->get(['id', 'slug', 'name', 'name_ar']);
        $categories = Category::query()->where('is_active', true)->orderBy('sort_order')->orderBy('name')->orderBy('id')
            ->get(['id', 'parent_id', 'slug', 'name', 'name_ar']);
        $collections = Collection::query()->where('is_active', true)->orderBy('sort_order')->orderBy('id')
            ->get(['id', 'slug', 'name', 'name_ar', 'type']);

        if (filled($brand = $filters['brand'] ?? null)) {
            $choice = $brands->first(fn (Brand $record) => in_array($brand, [(string) $record->id, $record->slug, $record->name, $record->name_ar], true));
            $query->whereIntegerInRaw('products.brand_id', $choice ? [$choice->id] : []);
        }
        if (filled($category = $filters['category'] ?? null)) {
            $slugs = self::CATEGORY_ALIASES[$category] ?? [$category];
            $ids = $categories->filter(fn (Category $record) => (string) $record->id === $category
                || in_array($record->slug, $slugs, true))->modelKeys();
            $query->where(fn (Builder $matches) => $matches->whereIn('products.category_id', $ids)
                ->orWhereHas('category', fn (Builder $child) => $child->whereIn('parent_id', $ids)));
        }

        $collection = $collections->firstWhere('slug', $filters['collection'] ?? null);
        if ($collection) {
            $byBrand = $collection->type === 'brand';
            $pivot = $byBrand ? 'collection_brands' : 'collection_products';
            $member = $byBrand ? 'brand_id' : 'product_id';
            $productKey = $byBrand ? 'products.brand_id' : 'products.id';
            $query->join($pivot, $pivot.'.'.$member, '=', $productKey)
                ->where($pivot.'.collection_id', $collection->id);
            if ($byBrand) {
                $query->whereIn('products.brand_id', $brands->modelKeys());
            }
        }

        if ($sort = $filters['sort'] ?? null) {
            $query->orderByCatalogueName($sort);
        } elseif (isset($pivot)) {
            $query->orderBy($pivot.'.sort_order');
        } else {
            $query->orderByDesc('products.is_featured');
        }

        $total = $query->toBase()->getCountForPagination();
        $page = min($filters['page'] ?? 1, max(1, (int) ceil($total / self::PER_PAGE)));
        $result = $query->orderBy('products.id')->paginate(self::PER_PAGE, page: $page, total: $total);
        $records = $result->getCollection();

        if ($saved && $records->isNotEmpty()) {
            $listed = Product::query()->listedIn($country)->whereKey($records->modelKeys())->pluck('id')->flip();
            foreach ($records as $product) {
                if (! $listed->has($product->id)) {
                    $product->setRelation('variants', new ModelCollection);
                }
            }
        }
        RetailAvailability::loadForCards($records, $market->current);
        $skuRows = ProductVariant::query()->where('is_active', true)->whereIn('product_id', $records->modelKeys())
            ->orderByDesc('is_default')->orderBy('sort_order')->orderBy('id')->get(['product_id', 'sku'])->groupBy('product_id');
        $categoryNames = $categories->keyBy('id');

        return response()->json([
            'products' => $records->map(fn (Product $product) => [
                ...Catalogue::shoppingProduct($product),
                'skus' => $skuRows->get($product->id, collect())->pluck('sku')->all(),
            ]),
            'page' => $result->currentPage(),
            'lastPage' => $result->lastPage(),
            'total' => $result->total(),
            'from' => $result->firstItem(),
            'to' => $result->lastItem(),
            'collections' => $collections->map(fn (Collection $record) => [
                'id' => $record->slug,
                'title' => StorefrontLocale::text($record, 'name'),
            ]),
            'brands' => $brands->map(fn (Brand $record) => [
                'value' => (string) $record->id,
                'slug' => $record->slug,
                'name' => $record->name,
                'label' => StorefrontLocale::text($record, 'name'),
            ]),
            'categories' => $categories->map(fn (Category $record) => [
                'value' => (string) $record->id,
                'slug' => $record->slug,
                'name' => StorefrontLocale::text($record, 'name'),
                'parentId' => $record->parent_id === null ? null : (string) $record->parent_id,
                'label' => implode(' › ', array_filter([
                    StorefrontLocale::text($categoryNames->get($record->parent_id), 'name'),
                    StorefrontLocale::text($record, 'name'),
                ])),
            ]),
        ], headers: ['Cache-Control' => 'private, no-store']);
    }

    /** @param Builder<Product> $query */
    private function restrictToSaved(Builder $query, array $keys): void
    {
        $ids = [];
        $skus = [];
        foreach (array_unique($keys) as $key) {
            if (preg_match('/^catalogue:([1-9][0-9]{0,18})$/D', $key, $match)) {
                $ids[] = (int) $match[1];
            } elseif (str_starts_with($key, 'sku:')) {
                $skus[] = substr($key, 4);
            }
        }

        $query->where(fn (Builder $saved) => $saved->whereIntegerInRaw('products.id', $ids)
            ->when($skus, fn (Builder $matches) => $matches->orWhereHas('variants', fn (Builder $variant) => $variant
                ->where('is_active', true)->whereIn('sku', $skus))));
    }
}
