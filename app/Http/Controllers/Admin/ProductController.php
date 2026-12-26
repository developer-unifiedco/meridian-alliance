<?php

namespace App\Http\Controllers\Admin;

use App\Actions\CatalogueMedia;
use App\Actions\SkuQrCodes;
use App\Catalogue\MarketPricing;
use App\Checkout\CheckoutReservations;
use App\Http\Controllers\Controller;
use App\Inventory\StockLevels;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductAttachment;
use App\Models\ProductVariant;
use App\Models\Warehouse;
use App\Support\AdminWarehouse;
use App\Support\DeliveryCountries;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class ProductController extends Controller
{
    private const ARABIC_TEXT_LIMITS = [
        'name_ar' => 200, 'description_ar' => 16000, 'flavour_ar' => 160, 'ingredients_ar' => 8000,
        'allergens_ar' => 3000, 'nutrition_facts_ar' => 8000, 'shelf_life_ar' => 120, 'origin_ar' => 200,
        'storage_instructions_ar' => 3000, 'use_cases_ar' => 1000, 'search_aliases_ar' => 1000, 'badge_ar' => 80,
    ];

    private const MARKET_PRICE_RULES = [
        'market_prices' => ['sometimes', 'array'],
        'market_prices.*' => ['required', 'array:currency,regular_price,offer_price'],
    ];

    private const IMAGE_RULES = [
        'image_mode' => ['sometimes', 'in:shared,variant'],
        'shared_images' => ['sometimes', 'array', 'max:20'],
        'shared_images.*' => ['required', 'image', 'max:4096'],
        'variants.*.images' => ['sometimes', 'array', 'max:20'],
        'variants.*.images.*' => ['required', 'image', 'max:4096'],
    ];

    public function __construct(
        private readonly StockLevels $stockLevels,
        private readonly CheckoutReservations $reservations,
    ) {}

    public function index(Request $request): Response
    {
        $search = trim((string) $request->string('search'));
        $brandId = $request->integer('brand_id');
        $categoryId = $request->integer('category_id');
        $status = (string) $request->string('status', 'all');

        $counts = [
            'all' => Product::query()->count(),
            'active' => Product::query()->where('is_active', true)->count(),
            'featured' => Product::query()->where('is_featured', true)->count(),
            'low_stock' => Product::query()
                ->whereHas('variants.stocks', fn ($sq) => $sq->lowStock())
                ->count(),
            'hidden' => Product::query()->where('is_active', false)->count(),
        ];

        $products = Product::query()
            ->with([
                'brand:id,name',
                'category:id,name,parent_id',
                'variants' => fn ($q) => $q->orderByDesc('is_default')->orderBy('sort_order')->with([
                    'marketPrices:product_variant_id,country_code,regular_price,offer_price',
                    'stocks' => fn ($stocks) => $stocks->withSellableQuantity(),
                ]),
                'attachments' => fn ($q) => $q->orderByDesc('is_primary')->orderBy('sort_order')->orderBy('id'),
            ])
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($inner) use ($search) {
                    $inner->whereLike('name', "%{$search}%")
                        ->orWhereHas('brand', fn ($bq) => $bq->whereLike('name', "%{$search}%"))
                        ->orWhereHas('variants', fn ($vq) => $vq->whereLike('sku', "%{$search}%")->orWhereLike('barcode', "%{$search}%"));
                });
            })
            ->when($brandId > 0, fn ($q) => $q->where('brand_id', $brandId))
            ->when($categoryId > 0, fn ($q) => $q->where('category_id', $categoryId))
            ->when($status === 'active', fn ($q) => $q->where('is_active', true))
            ->when($status === 'featured', fn ($q) => $q->where('is_featured', true))
            ->when($status === 'hidden', fn ($q) => $q->where('is_active', false))
            ->when($status === 'low_stock', fn ($q) => $q->whereHas('variants.stocks', fn ($sq) => $sq->lowStock()))
            ->orderByDesc('id')
            ->paginate(16)
            ->withQueryString();

        return Inertia::render('admin/products', [
            'products' => $products,
            'pricingCountries' => MarketPricing::countries(),
            'imageUploadLimits' => CatalogueMedia::galleryUploadLimits(),
            'counts' => $counts,
            'originOptions' => DeliveryCountries::options(),
            'photoOptions' => $this->productPhotos(),
            'defaultBrand' => Brand::query()->orderBy('name')->orderBy('id')->first(['id', 'name']),
            'defaultCategory' => Category::query()
                ->orderBy('parent_id')
                ->orderBy('name')
                ->orderBy('id')->first(['id', 'name']),
            'filters' => [
                'search' => $search,
                'brand_label' => $brandId ? Brand::query()->whereKey($brandId)->value('name') : null,
                'category_label' => $categoryId ? Category::query()->whereKey($categoryId)->value('name') : null,
                'brand_id' => $brandId > 0 ? (string) $brandId : '',
                'category_id' => $categoryId > 0 ? (string) $categoryId : '',
                'status' => $status,
            ],
        ]);
    }

    public function show(Request $request, Product $product): Response
    {
        $warehouse = AdminWarehouse::fromRequest($request)->current;
        $warehouseId = $warehouse?->id;
        $product->load([
            'brand:id,name',
            'category:id,name,parent_id',
            'attachments' => fn ($q) => $q->orderByDesc('is_primary')->orderBy('sort_order')->orderBy('id'),
            'variants' => fn ($q) => $q
                ->orderByDesc('is_default')
                ->orderBy('sort_order')
                ->withCount(['batches' => fn ($q) => $q->where('warehouse_id', $warehouseId),
                    'batches as receivable_batches_count' => fn ($q) => $q->where('warehouse_id', $warehouseId)->unexpired($warehouse)])
                ->with([
                    'marketPrices:product_variant_id,country_code,regular_price,offer_price',
                    'stock' => fn ($q) => $q->where('warehouse_id', $warehouseId)->withSellableQuantity(),
                    'defaultStockBatch' => fn ($q) => $q->where('warehouse_id', $warehouseId)->limit(1),
                    'batches' => fn ($q) => $q->where('warehouse_id', $warehouseId)->latest()->orderByDesc('id')->limit(3),
                ]),
        ]);

        return Inertia::render('admin/product-show', [
            'product' => $product,
            'pricingCountries' => MarketPricing::countries(),
            'warehouseId' => $warehouse ? (string) $warehouseId : '',
            'warehouseName' => $warehouse?->name,
            'today' => $warehouse?->stockDate(),
            'foodInformation' => (object) $product->foodInformation(),
        ]);
    }

    public function batches(Request $request, Product $product, ProductVariant $variant): Response
    {
        $warehouse = AdminWarehouse::fromRequest($request)->current;
        abort_if($warehouse === null, 404);

        return Inertia::render('admin/variant-batches', [
            'product' => $product->only('id', 'name'),
            'variant' => $variant->only('id', 'name', 'sku'),
            'warehouse' => $warehouse->only('id', 'name'),
            'today' => $warehouse->stockDate(),
            'batches' => $variant->batches()->where('warehouse_id', $warehouse->id)->orderBy('expires_at')->orderBy('id')->paginate(25)->withQueryString(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'brand_id' => ['required', 'integer', 'exists:brands,id'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'name' => ['required', 'string', 'max:200'],
            'slug' => ['nullable', 'string', 'max:220', 'unique:products,slug'],
            'description' => ['nullable', 'string'],
            ...array_map(fn ($limit) => ['nullable', 'string', 'max:'.$limit], self::ARABIC_TEXT_LIMITS),
            ...$this->foodRules(),
            'use_cases' => ['nullable', 'string', 'max:1000'],
            'search_aliases' => ['nullable', 'string', 'max:1000'],
            'badge' => ['nullable', 'string', 'max:80'],
            'is_active' => ['boolean'],
            'is_featured' => ['boolean'],
            ...$this->variantListRules($request),
            'image_path' => ['nullable', 'string', 'max:500'],
            'product_photo' => $this->photoRules(),
            'image_file' => ['nullable', 'image', 'max:4096'],
            ...self::IMAGE_RULES,
        ]);

        $this->saveWithImages(function (SkuQrCodes $codes, array &$storedPaths) use ($request, $validated): void {
            MarketPricing::validateAndLockCountries($validated['variants']);
            $baseSlug = ($validated['slug'] ?? '') !== '' ? (string) $validated['slug'] : Str::slug((string) $validated['name']);
            $slug = $this->uniqueSlug($baseSlug);

            $product = Product::create([
                'brand_id' => $validated['brand_id'],
                'category_id' => $validated['category_id'],
                'name' => $validated['name'],
                'slug' => $slug,
                'description' => $validated['description'] ?? null,
                ...Arr::only($validated, array_keys(self::ARABIC_TEXT_LIMITS)),
                ...Arr::only($validated, ['use_cases', 'search_aliases', ...Product::FOOD_FIELDS]),
                'badge' => $validated['badge'] ?? null,
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'is_featured' => (bool) ($validated['is_featured'] ?? false),
                ...Arr::only($validated, ['image_mode']),
            ]);

            foreach ($validated['variants'] as $idx => $vData) {
                $variant = $this->saveVariant(new ProductVariant, [
                    'product_id' => $product->id,
                    'sku' => $vData['sku'],
                    'name' => $vData['name'],
                    ...Arr::only($vData, ['name_ar']),
                    'price' => number_format((float) $vData['price'], 3, '.', ''),
                    'compare_at_price' => isset($vData['compare_at_price']) && $vData['compare_at_price'] !== ''
                        ? number_format((float) $vData['compare_at_price'], 3, '.', '')
                        : null,
                    'is_default' => (bool) ($vData['is_default'] ?? ($idx === 0)),
                    'is_active' => (bool) ($vData['is_active'] ?? true),
                    'sort_order' => $idx + 1,
                    ...$this->packaging($vData, creating: true),
                ], $codes, "variants.{$idx}.");
                MarketPricing::syncVariant($variant, $vData['market_prices'] ?? []);
                $this->appendImages($product, $vData['images'] ?? [], $storedPaths, $variant->id);
            }

            $this->storeAttachmentIfProvided($request, $product, $validated['product_photo'] ?? $validated['image_path'] ?? null, $storedPaths);
            $this->appendImages($product, $validated['shared_images'] ?? [], $storedPaths);
        });

        return back()->with('success', 'Product created.');
    }

    public function update(Request $request, Product $product): RedirectResponse
    {
        $validated = $request->validate([
            'brand_id' => ['required', 'integer', 'exists:brands,id'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'name' => ['required', 'string', 'max:200'],
            'slug' => ['nullable', 'string', 'max:220', Rule::unique('products', 'slug')->ignore($product->id)],
            'description' => ['nullable', 'string'],
            ...array_map(fn ($limit) => ['nullable', 'string', 'max:'.$limit], self::ARABIC_TEXT_LIMITS),
            ...$this->foodRules(),
            'use_cases' => ['nullable', 'string', 'max:1000'],
            'search_aliases' => ['nullable', 'string', 'max:1000'],
            'badge' => ['nullable', 'string', 'max:80'],
            'is_active' => ['boolean'],
            'is_featured' => ['boolean'],
            ...$this->variantListRules($request, $product),
            'image_path' => ['nullable', 'string', 'max:500'],
            'product_photo' => $this->photoRules(),
            'image_file' => ['nullable', 'image', 'max:4096'],
            ...self::IMAGE_RULES,
            'removed_images' => ['sometimes', 'array'],
            'removed_images.*' => ['required', 'integer', 'distinct', Rule::exists('product_attachments', 'id')->where('product_id', $product->id)],
        ]);

        $this->saveWithImages(function (SkuQrCodes $codes, array &$storedPaths) use ($request, $product, $validated): void {
            MarketPricing::validateAndLockCountries($validated['variants']);
            $product = Product::query()->lockForUpdate()->findOrFail($product->id);
            $product->update([
                'brand_id' => $validated['brand_id'],
                'category_id' => $validated['category_id'],
                'name' => $validated['name'],
                'slug' => ($validated['slug'] ?? '') !== '' ? (string) $validated['slug'] : $product->slug,
                'description' => $validated['description'] ?? null,
                ...Arr::only($validated, array_keys(self::ARABIC_TEXT_LIMITS)),
                ...Arr::only($validated, ['use_cases', 'search_aliases', ...Product::FOOD_FIELDS]),
                ...Arr::only($validated, ['badge']),
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'is_featured' => (bool) ($validated['is_featured'] ?? false),
                ...Arr::only($validated, ['image_mode']),
            ]);

            $product->attachments()->whereIn('id', $validated['removed_images'] ?? [])->delete();
            $this->syncProductVariants($product, $validated['variants'], $codes, $storedPaths);

            $this->storeAttachmentIfProvided($request, $product, $validated['product_photo'] ?? $validated['image_path'] ?? null, $storedPaths);
            $this->appendImages($product, $validated['shared_images'] ?? [], $storedPaths);
        });

        return back()->with('success', 'Product updated.');
    }

    public function storeVariant(Request $request, Product $product): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'name_ar' => ['nullable', 'string', 'max:150'],
            'sku' => $this->skuRules(),
            'barcode' => $this->barcodeRules(),
            ...$this->packagingRules(),
            ...self::MARKET_PRICE_RULES,
            'price' => ['required', 'numeric', 'between:0,9999999.999', 'decimal:0,3'],
            'is_active' => ['required', 'boolean'],
            'is_default' => ['required', 'boolean'],
        ]);

        $this->saveWithImages(function (SkuQrCodes $codes) use ($product, $data): void {
            MarketPricing::validateAndLockCountries([$data], prefix: '');
            Product::query()->lockForUpdate()->findOrFail($product->id);
            $lastPosition = $product->variants()->max('sort_order');
            $makeDefault = $lastPosition === null || $data['is_default'];

            if ($makeDefault) {
                $product->variants()->where('is_default', true)->update(['is_default' => false]);
            }

            $variant = $this->saveVariant($product->variants()->make(), [
                'name' => $data['name'],
                ...Arr::only($data, ['name_ar']),
                'sku' => $data['sku'],
                'price' => $data['price'],
                'is_active' => $data['is_active'],
                'is_default' => $makeDefault,
                'sort_order' => $lastPosition + 1,
                ...$this->packaging($data, creating: true),
            ], $codes);
            MarketPricing::syncVariant($variant, $data['market_prices'] ?? []);
        });

        return to_route('admin.products.show', $product);
    }

    public function syncVariants(Request $request, Product $product): RedirectResponse
    {
        $validated = $request->validate($this->variantListRules($request, $product));

        $this->saveWithImages(function (SkuQrCodes $codes, array &$storedPaths) use ($product, $validated): void {
            MarketPricing::validateAndLockCountries($validated['variants']);
            $product = Product::query()->lockForUpdate()->findOrFail($product->id);
            $this->syncProductVariants($product, $validated['variants'], $codes, $storedPaths);
        });

        return back()->with('success', 'Variants updated.');
    }

    public function addStock(Request $request, Product $product): RedirectResponse
    {
        $ids = $request->validate([
            'product_variant_id' => ['required', 'integer', Rule::exists('product_variants', 'id')->where('product_id', $product->id)],
            'warehouse_id' => ['required', 'integer', 'exists:warehouses,id'],
            'batch_mode' => ['required', 'in:existing,new'],
            'quantity' => ['required', 'integer', 'between:1,2147483647'],
        ]);

        DB::transaction(function () use ($request, $product, $ids): void {
            $variant = $product->variants()->lockForUpdate()->findOrFail($ids['product_variant_id']);
            $warehouse = Warehouse::query()->findOrFail($ids['warehouse_id']);

            if ($ids['batch_mode'] === 'existing') {
                $request->validate(['batch_id' => ['required', 'integer']]);
                $batch = $variant->batches()->unexpired($warehouse)->find($request->integer('batch_id'));
                if (! $batch) {
                    throw ValidationException::withMessages(['batch_id' => 'Choose an unexpired batch from this warehouse.']);
                }
                if ($batch->quantity > 2147483647 - $ids['quantity']) {
                    throw ValidationException::withMessages(['quantity' => 'The batch would exceed the stock limit.']);
                }
                $batch->increment('quantity', (int) $ids['quantity']);
            } else {
                $data = $request->validate([
                    'batch_number' => ['required', 'string', 'max:100', Rule::unique('batches', 'batch_number')->where(
                        fn ($query) => $query->where('product_variant_id', $variant->id)->where('warehouse_id', $warehouse->id),
                    )],
                    'expires_at' => ['required', 'date_format:Y-m-d', 'after_or_equal:manufactured_at'],
                    'manufactured_at' => ['nullable', 'date_format:Y-m-d'],
                ]);
                $variant->batches()->create([...$data, 'warehouse_id' => $warehouse->id, 'quantity' => $ids['quantity']]);
            }

            $this->stockLevels->sync($variant, $warehouse);
        }, attempts: 3);

        return back()->with('success', 'Stock added to batch.');
    }

    public function destroy(Product $product): RedirectResponse
    {
        DB::transaction(function () use ($product): void {
            $product = Product::query()->lockForUpdate()->findOrFail($product->id);
            $variants = $product->variants()->reorder('id')->lockForUpdate()->get();
            foreach ($variants as $variant) {
                $this->reservations->assertCanDelete($variant);
                SkuQrCodes::retire($variant);
            }
            $product->delete();
        });

        return back()->with('success', 'Product deleted.');
    }

    private function foodRules(): array
    {
        return [
            'flavour' => ['nullable', 'string', 'max:160'],
            'ingredients' => ['nullable', 'string', 'max:8000'],
            'allergens' => ['nullable', 'string', 'max:3000'],
            'nutrition_facts' => ['nullable', 'string', 'max:8000'],
            'shelf_life' => ['nullable', 'string', 'max:120'],
            'origin_country_code' => ['nullable', 'string', Rule::in(DeliveryCountries::codes())],
            'storage_instructions' => ['nullable', 'string', 'max:3000'],
        ];
    }

    private function packagingRules(string $prefix = ''): array
    {
        $quantity = ['nullable', 'integer', 'between:1,1000000'];
        $packQuantity = ['required_if:'.$prefix.'retail_unit,'.ProductVariant::PACK, ...$quantity];

        return Arr::prependKeysWith([
            'retail_unit' => ['nullable', Rule::in([ProductVariant::PIECE, ProductVariant::PACK])],
            'units_per_pack' => $packQuantity,
            'unit_weight_grams' => $packQuantity,
            'net_weight_grams' => $quantity,
            'carton_size' => $quantity,
            'wholesale_enabled' => ['nullable', 'boolean'],
        ], $prefix);
    }

    private function variantListRules(Request $request, ?Product $product = null): array
    {
        $existing = $product?->variants()->get(['id', 'sku'])->keyBy('id');
        $existingVariant = function (string $attribute) use ($request, $existing): ?ProductVariant {
            $id = $request->input(Str::beforeLast($attribute, '.').'.id');

            return is_int($id) || is_string($id) ? $existing?->get($id) : null;
        };

        return [
            'variants' => ['required', 'array', 'list', 'min:1'],
            'variants.*.id' => $product
                ? ['nullable', 'integer', 'distinct', Rule::exists('product_variants', 'id')->where('product_id', $product->id)]
                : ['prohibited'],
            'variants.*.sku' => Rule::forEach(fn ($value, string $attribute) => [
                ...$this->skuRules($existingVariant($attribute)), 'distinct',
            ]),
            'variants.*.barcode' => Rule::forEach(fn ($value, string $attribute) => [
                ...$this->barcodeRules($existingVariant($attribute)), 'distinct',
            ]),
            'variants.*.name' => ['required', 'string', 'max:150'],
            'variants.*.name_ar' => ['nullable', 'string', 'max:150'],
            'variants.*.price' => ['required', 'numeric', 'min:0'],
            'variants.*.compare_at_price' => ['nullable', 'numeric', 'min:0'],
            'variants.*.is_default' => ['boolean'],
            'variants.*.is_active' => ['boolean'],
            'variants.*.stock_quantity' => ['nullable', 'integer', 'in:0'],
            ...$this->packagingRules('variants.*.'),
            ...Arr::prependKeysWith(self::MARKET_PRICE_RULES, 'variants.*.'),
        ];
    }

    private function skuRules(?ProductVariant $variant = null): array
    {
        return ['bail', 'required', 'string', 'max:64', function (string $attribute, string $value, \Closure $fail) use ($variant): void {
            if ($value !== $variant?->sku && ! preg_match(ProductVariant::SKU_PATTERN, $value)) {
                $fail('Use MA- followed by uppercase letters or numbers separated by hyphens, such as MA-M048.');
            }
        }, Rule::unique('product_variants', 'sku')->ignore($variant?->id)];
    }

    private function barcodeRules(?ProductVariant $variant = null): array
    {
        return ['bail', 'nullable', 'string', 'max:64', 'regex:/\A[A-Za-z0-9._-]+\z/', Rule::unique('product_variants', 'barcode')->ignore($variant?->id)];
    }

    private function packaging(array $data, bool $creating): array
    {
        $fields = Arr::only($data, ProductVariant::PACKAGING_FIELDS);
        if (! isset($fields['wholesale_enabled'])) {
            unset($fields['wholesale_enabled']);
        }
        if ($creating) {
            $fields['retail_unit'] ??= ProductVariant::PIECE;
        } elseif (! isset($fields['retail_unit'])) {
            unset($fields['retail_unit']);
        }
        if (($fields['retail_unit'] ?? null) === ProductVariant::PIECE) {
            $fields['units_per_pack'] = 1;
            $fields['unit_weight_grams'] = null;
        }

        return $fields;
    }

    /** @param array<string, mixed> $data */
    private function saveVariant(ProductVariant $variant, array $data, SkuQrCodes $codes, string $errorPrefix = ''): ProductVariant
    {
        $variant->fill($data);
        if ($variant->retail_unit === ProductVariant::PACK) {
            $errors = [];
            if (! $variant->units_per_pack) {
                $errors[$errorPrefix.'units_per_pack'] = 'Enter the number of pieces in the pack.';
            }
            if (! $variant->unit_weight_grams) {
                $errors[$errorPrefix.'unit_weight_grams'] = 'Enter the weight of one piece in grams.';
            }
            if ($errors !== []) {
                throw ValidationException::withMessages($errors);
            }

            $total = $variant->units_per_pack * $variant->unit_weight_grams;
            if ($total > 1000000) {
                throw ValidationException::withMessages([$errorPrefix.'unit_weight_grams' => 'The total net weight must be 1,000,000 g or less.']);
            }
            $variant->net_weight_grams = $total;
        } elseif ($variant->unit_weight_grams !== null) {
            throw ValidationException::withMessages([$errorPrefix.'retail_unit' => 'Choose Retail pack to enter a weight per piece.']);
        }
        $codes->prepare($variant, $errorPrefix.'sku');

        try {
            $variant->save();
        } catch (UniqueConstraintViolationException $e) {
            foreach (['sku' => 'SKU', 'barcode' => 'barcode'] as $field => $label) {
                if (in_array($field, $e->columns, true) || $e->index === "product_variants_{$field}_unique") {
                    throw ValidationException::withMessages([$errorPrefix.$field => __('validation.unique', ['attribute' => $label])]);
                }
            }

            throw $e;
        }

        return $variant;
    }

    private function photoRules(): array
    {
        return ['nullable', 'string', 'prohibited_if:image_mode,variant', Rule::in(array_column($this->productPhotos(), 'value'))];
    }

    /** @return list<array{value: string, label: string}> */
    private function productPhotos(): array
    {
        return collect(glob(public_path('assets/images/*')) ?: [])
            ->filter(fn (string $file) => is_file($file) && preg_match('/\.(jpe?g|png|webp)$/i', $file))
            ->map(fn (string $file) => ['value' => 'assets/images/'.basename($file), 'label' => basename($file)])
            ->values()->all();
    }

    /**
     * @param  array<int, array<string, mixed>>  $variantsData
     * @param  list<string>  $storedPaths
     */
    private function syncProductVariants(Product $product, array $variantsData, SkuQrCodes $codes, array &$storedPaths): void
    {
        $product->variants()->reorder('id')->lockForUpdate()->get(['id']);
        $hasDefault = collect($variantsData)->contains(fn (array $v): bool => (bool) ($v['is_default'] ?? false));
        $keptIds = [];

        foreach ($variantsData as $idx => $vData) {
            $variantId = isset($vData['id']) ? (int) $vData['id'] : null;

            $payload = [
                'product_id' => $product->id,
                'sku' => $vData['sku'],
                'name' => $vData['name'],
                ...Arr::only($vData, ['name_ar']),
                'price' => number_format((float) $vData['price'], 3, '.', ''),
                'compare_at_price' => isset($vData['compare_at_price']) && $vData['compare_at_price'] !== ''
                    ? number_format((float) $vData['compare_at_price'], 3, '.', '')
                    : null,
                'is_default' => $hasDefault ? (bool) ($vData['is_default'] ?? false) : ($idx === 0),
                'is_active' => (bool) ($vData['is_active'] ?? true),
                'sort_order' => $idx + 1,
                ...$this->packaging($vData, creating: $variantId === null),
            ];

            if ($variantId !== null) {
                $variant = $product->variants()
                    ->lockForUpdate()
                    ->findOrFail($variantId);
            } else {
                $variant = new ProductVariant;
            }
            $this->saveVariant($variant, $payload, $codes, "variants.{$idx}.");
            MarketPricing::syncVariant($variant, $vData['market_prices'] ?? []);

            $this->appendImages($product, $vData['images'] ?? [], $storedPaths, $variant->id);

            $keptIds[] = $variant->id;
        }

        $removed = $product->variants()->whereNotIn('id', $keptIds)->reorder('id')->lockForUpdate()->get();
        foreach ($removed as $variant) {
            $this->reservations->assertCanDelete($variant);
            SkuQrCodes::retire($variant);
            $variant->attachments()->delete();
            $variant->delete();
        }
    }

    private function uniqueSlug(string $baseSlug): string
    {
        $slug = $baseSlug !== '' ? $baseSlug : 'product';
        $candidate = $slug;
        $counter = 2;
        while (Product::query()->where('slug', $candidate)->exists()) {
            $candidate = "{$slug}-{$counter}";
            $counter++;
        }

        return $candidate;
    }

    private function saveWithImages(\Closure $save): void
    {
        SkuQrCodes::save(function (SkuQrCodes $codes) use ($save): void {
            $storedPaths = [];
            try {
                DB::transaction(function () use ($save, &$storedPaths, $codes): void {
                    $save($codes, $storedPaths);
                });
            } catch (Throwable $exception) {
                foreach ($storedPaths as $path) {
                    if (! ProductAttachment::query()->useWritePdo()->where('path', $path)->exists()) {
                        CatalogueMedia::delete($path);
                    }
                }
                throw $exception;
            }
        });
    }

    private function appendImages(Product $product, array $files, array &$storedPaths, ?int $variantId = null): void
    {
        if ($files === []) {
            return;
        }

        $gallery = $product->attachments()->where('product_variant_id', $variantId);
        $position = $gallery->max('sort_order');
        foreach ($files as $file) {
            $storedPaths[] = $path = CatalogueMedia::store($product, $file, 'gallery_images');
            $product->attachments()->create([
                'product_variant_id' => $variantId,
                'path' => $path,
                'alt_text' => $product->name,
                'is_primary' => $position === null,
                'sort_order' => $position = ($position ?? -1) + 1,
            ]);
        }
    }

    private function storeAttachmentIfProvided(Request $request, Product $product, ?string $imagePath, array &$storedPaths): void
    {
        $file = $request->file('image_file');
        if ($file) {
            $storedPaths[] = $path = CatalogueMedia::store($product, $file, 'image_file');
        } else {
            $path = filled($imagePath) ? ltrim(trim($imagePath), '/') : null;
        }

        if ($path === null) {
            return;
        }

        $product->attachments()->whereNull('product_variant_id')->update(['is_primary' => false]);

        ProductAttachment::updateOrCreate(
            ['product_id' => $product->id, 'product_variant_id' => null, 'path' => $path],
            [
                'alt_text' => $product->name,
                'is_primary' => true,
                'sort_order' => 0,
            ],
        );
    }
}
