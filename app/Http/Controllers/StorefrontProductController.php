<?php

namespace App\Http\Controllers;

use App\Constants\OrderStatus;
use App\Constants\PaymentStatus;
use App\Homepage\Catalogue;
use App\Inventory\RetailAvailability;
use App\Inventory\StockLevels;
use App\Models\OrderProduct;
use App\Models\Product;
use App\Models\ProductReview;
use App\Models\ProductVariant;
use App\Models\Wishlist;
use App\Seo\StorefrontSeo;
use App\Support\ShoppingCountry;
use App\Support\StorefrontLocale;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class StorefrontProductController extends Controller
{
    public function show(Request $request, int $id): Response
    {
        $market = ShoppingCountry::fromRequest($request);
        /** @var Product $product */
        $product = Catalogue::query('products', market: $market)
            ->with([
                'brand:id,name,name_ar,description,description_ar,is_active',
                'category:id,name,name_ar,parent_id,is_active',
                'category.parent:id,name,name_ar,is_active',
                'attachments' => fn ($query) => $query
                    ->forProductImageMode()
                    ->where(fn ($photos) => $photos->whereNull('product_variant_id')
                        ->orWhereHas('variant', fn ($variant) => $variant->pricedIn($market->current?->code)))
                    ->orderByDesc('is_primary')->orderBy('sort_order')->orderBy('id'),
            ])
            ->findOrFail($id);

        $category = $product->category;
        /** @var Collection<int, Product> $similar */
        $related = Catalogue::query('products', market: $market)
            ->with('category.parent:id,name,name_ar')
            ->whereKeyNot($product->id);
        if ($category) {
            $related->where(fn ($query) => $query->where('category_id', $category->id)
                ->when($category->parent_id, fn ($siblings) => $siblings
                    ->orWhereHas('category', fn ($record) => $record->where('parent_id', $category->parent_id))))
                ->orderByRaw('CASE WHEN products.category_id = ? THEN 0 ELSE 1 END', [$category->id]);
        } else {
            $related->where('brand_id', $product->brand_id);
        }
        $similar = $related
            ->orderByDesc('is_featured')->orderBy('name')->orderBy('id')
            ->limit(5)->get();
        RetailAvailability::loadForCards($similar, $market->current);

        $requestedVariant = $request->query('variant');
        $initialVariant = is_string($requestedVariant)
            ? $product->variants->first(fn ($variant) => (string) $variant->id === $requestedVariant)
            : null;
        $categories = collect([$category?->parent, $category])
            ->filter(fn ($item) => $item?->is_active === true)
            ->map(fn ($item) => ['name' => StorefrontLocale::text($item, 'name'), 'href' => route('products', ['category' => $item->id], false)])
            ->values();

        $warehouse = $market->current?->warehouse;
        $availability = ProductVariant::query()->whereKey($product->variants->modelKeys())
            ->select('product_variants.id')->selectRaw(StockLevels::AVAILABLE.' AS available_quantity');
        StockLevels::joinAvailability($availability, $warehouse);
        $quantities = $availability->pluck('available_quantity', 'product_variants.id');
        $expiry = $warehouse ? StockLevels::sellableBatches($warehouse)
            ->whereIn('product_variant_id', $product->variants->modelKeys())
            ->selectRaw('product_variant_id, MIN(expires_at) AS earliest_expiry')
            ->groupBy('product_variant_id')
            ->pluck('earliest_expiry', 'product_variant_id')
            ->map(fn (string $date) => substr($date, 0, 10)) : collect();
        $product->variants->load(['stock' => fn ($stock) => $stock->where('warehouse_id', $warehouse?->id)]);
        foreach ($product->variants as $variant) {
            $variant->available_quantity = max(0, (int) $quantities->get($variant->id, 0));
        }
        $card = Catalogue::shoppingProduct($product);
        $country = $market->current;
        $savedBy = Wishlist::query()->whereHas('variant', fn ($variant) => $variant->where('product_id', $id))
            ->distinct()->count('user_id');

        return Inertia::render('product-details', [
            'product' => $card,
            'head' => StorefrontSeo::product($product, $card),
            'initialVariantId' => $initialVariant?->id,
            'description' => StorefrontLocale::text($product, 'description'),
            'brandDescription' => StorefrontLocale::text($product->brand, 'description'),
            'brandHref' => $product->brand?->is_active
                ? route('discover', ['source' => 'brands', 'id' => $product->brand_id], false) : null,
            'useCases' => StorefrontLocale::text($product, 'use_cases'),
            'variantDetails' => $product->variants->mapWithKeys(fn ($variant) => [$variant->id => [
                'stock' => $variant->available_quantity,
                'lowStockThreshold' => $variant->stock?->low_stock_threshold,
                ...Catalogue::retailPack($variant),
                'earliestExpiry' => $variant->available_quantity > 0 ? $expiry->get($variant->id) : null,
            ]]),
            'delivery' => $country?->canDeliver() ? [
                'fee' => $country->deliveryAreas->isEmpty() && $country->delivery_fee !== null ? (float) $country->delivery_fee : null,
                'areaRates' => $country->deliveryAreas->isNotEmpty(),
                'country' => $country->shoppingOption(localized: true)['name'],
                'currency' => $country->currency_code,
                'estimate' => ['min' => $country->delivery_min_days, 'max' => $country->delivery_max_days],
                'freeThreshold' => $country->free_delivery_threshold === null ? null : (float) $country->free_delivery_threshold,
            ] : null,
            'savedBy' => $savedBy,
            'bestSellerRank' => $this->bestSellerRank($product),
            'reviews' => $this->reviews($request, $id),
            'foodInformation' => (object) $product->foodInformation(localized: true),
            'photos' => $product->attachments->map(fn ($photo) => [
                'id' => $photo->id,
                'src' => get_file_asset($photo->path),
                'alt' => StorefrontLocale::language() === 'ar' ? $card['name'] : ($photo->alt_text ?: $card['name']),
                'variantId' => $photo->product_variant_id,
            ]),
            'imageMode' => $product->image_mode,
            'categories' => $categories,
            'categoryHref' => $category?->is_active ? route('products', ['category' => $category->id], false) : null,
            'variantOptionsUrl' => route('storefront.products.variants', ['id' => $id], false),
            'similarProducts' => $similar->map(Catalogue::shoppingProduct(...)),
        ]);
    }

    private function reviews(Request $request, int $id): array
    {
        $query = ProductReview::query()->where('product_id', $id);
        $rating = (clone $query)->selectRaw('count(*) as total, avg(rating) as average')->first();
        $pageNumber = max(1, min($request->integer('reviews_page', 1), (int) ceil($rating->total / 6)));
        $page = (clone $query)->orderByDesc('created_at')->orderByDesc('id')
            ->paginate(6, ['id', 'rating', 'body', 'created_at'], 'reviews_page', $pageNumber);
        $userId = $request->user()?->id;
        $own = $userId ? (clone $query)->where('user_id', $userId)->first(['rating', 'body']) : null;

        return [
            'count' => (int) $rating->total,
            'average' => $rating->average === null ? null : round((float) $rating->average, 1),
            'items' => $page->getCollection()->map(fn ($review) => [
                'id' => $review->id,
                'rating' => $review->rating,
                'body' => $review->body,
                'date' => $review->created_at->toDateString(),
            ]),
            'page' => $page->currentPage(),
            'lastPage' => $page->lastPage(),
            'canReview' => $userId !== null && ProductReview::canReview($userId, $id),
            'own' => $own,
        ];
    }

    private function bestSellerRank(Product $product): ?int
    {
        if ($product->category_id === null) {
            return null;
        }

        $ranked = OrderProduct::query()
            ->join('orders', 'orders.id', '=', 'order_products.order_id')
            ->join('product_variants', 'product_variants.id', '=', 'order_products.product_variant_id')
            ->join('products', 'products.id', '=', 'product_variants.product_id')
            ->where('products.category_id', $product->category_id)->where('products.is_active', true)
            ->where('orders.status', OrderStatus::DELIVERED)->where('orders.payment_status', PaymentStatus::PAID)
            ->where('orders.created_at', '>=', now()->subDays(90))
            ->groupBy('products.id')->selectRaw('products.id as product_id, sum(order_products.quantity) as units')
            ->orderByDesc('units')->orderBy('products.id')->limit(25)->get();
        $position = $ranked->search(fn ($row) => (int) $row->product_id === $product->id);

        return $position === false ? null : $position + 1;
    }

    public function variants(Request $request, int $id): JsonResponse
    {
        $request->validate([
            'q' => 'nullable|string|max:200',
            'page' => 'sometimes|integer|min:1|max:1000000',
        ]);

        $countryCode = ShoppingCountry::fromRequest($request)->current?->code;
        $product = Product::query()->listedIn($countryCode)->findOrFail($id);
        $options = $product->variants()->pricedIn($countryCode);
        $search = trim($request->string('q')->toString());
        foreach (preg_split('/\s+/u', $search, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $term) {
            $options->where(fn ($query) => $query->whereLike('name', "%{$term}%")->orWhereLike('name_ar', "%{$term}%"));
        }

        $page = $options->orderByDesc('is_default')->orderBy('sort_order')->orderBy('id')->simplePaginate(25, ['id', 'name', 'name_ar']);

        return response()->json([
            'items' => $page->getCollection()->map(fn ($variant) => ['value' => (string) $variant->id, 'label' => StorefrontLocale::text($variant, 'name')]),
            'hasMore' => $page->hasMorePages(),
        ]);
    }
}
