<?php

namespace App\Http\Controllers\Admin;

use App\Actions\CatalogueImage;
use App\Actions\CatalogueMedia;
use App\Actions\SkuQrCodes;
use App\Catalogue\FoodInformation;
use App\Http\Controllers\Controller;
use App\Models\WholesaleProduct;
use App\Models\WholesaleProductAttachment;
use App\Models\WholesaleVariant;
use App\Support\DeliveryCountries;
use App\Wholesale\WholesaleCatalogue;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class WholesaleProductController extends Controller
{
    public function index(Request $request): Response|RedirectResponse
    {
        $search = trim((string) $request->string('search'));
        $status = (string) $request->string('status', 'all');
        $status = in_array($status, ['published', 'hidden'], true) ? $status : 'all';

        $products = WholesaleProduct::query()->with(['variants', 'attachments'])
            ->when($search !== '', fn ($query) => $query->where(fn ($matches) => $matches
                ->whereLike('name', "%{$search}%")->orWhereLike('name_ar', "%{$search}%")
                ->orWhereHas('variants', fn (Builder $variants) => $variants->whereLike('sku', "%{$search}%"))
                ->orWhereLike('brand', "%{$search}%")->orWhereLike('brand_ar', "%{$search}%")
                ->orWhereLike('category', "%{$search}%")->orWhereLike('category_ar', "%{$search}%")))
            ->when($status !== 'all', fn ($query) => $query->where('is_active', $status === 'published'))
            ->orderBy('name')->orderBy('id')
            ->paginate(16)->withQueryString();

        if ($products->currentPage() > $products->lastPage()) {
            return redirect()->to($products->url($products->lastPage()));
        }

        $products->through(fn (WholesaleProduct $product) => [
            ...$product->toArray(),
            'variants' => $product->variants->map(fn (WholesaleVariant $variant) => [
                ...$variant->toArray(),
                ...WholesaleCatalogue::carton($variant->carton_size, $variant->net_weight_grams, $variant->unit),
            ]),
            'image' => get_file_asset($product->image),
            'attachments' => [
                ...($product->image ? [[
                    'id' => WholesaleProduct::LEGACY_IMAGE_ID,
                    'path' => get_file_asset($product->image),
                    'product_variant_id' => null,
                ]] : []),
                ...$product->attachments->map(fn (WholesaleProductAttachment $attachment) => [
                    'id' => $attachment->id,
                    'path' => get_file_asset($attachment->path),
                    'product_variant_id' => $attachment->wholesale_variant_id,
                ]),
            ],
        ]);

        return Inertia::render('admin/wholesale-products', [
            'products' => $products,
            'filters' => ['search' => $search, 'status' => $status],
            'originOptions' => DeliveryCountries::options(),
            'imageUploadLimits' => CatalogueMedia::galleryUploadLimits(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->save($request, new WholesaleProduct);

        return back(303)->with('success', 'Wholesale product added.');
    }

    public function update(Request $request, WholesaleProduct $wholesaleProduct): RedirectResponse
    {
        $this->save($request, $wholesaleProduct);

        return back(303)->with('success', 'Wholesale product saved.');
    }

    public function destroy(WholesaleProduct $wholesaleProduct): RedirectResponse
    {
        DB::transaction(function () use ($wholesaleProduct): void {
            $product = WholesaleProduct::query()->lockForUpdate()->findOrFail($wholesaleProduct->id);
            foreach ($product->variants as $variant) {
                SkuQrCodes::retire($variant);
            }
            foreach ($product->attachments as $attachment) {
                CatalogueImage::deleteAfterCommit($product, $attachment->path);
            }
            CatalogueImage::deleteAfterCommit($product, $product->image);
            $product->delete();
        });

        return back(303)->with('success', 'Wholesale product deleted.');
    }

    private function save(Request $request, WholesaleProduct $product): void
    {
        $foodRules = FoodInformation::rules();
        $variantIds = $product->exists ? $product->variants()->pluck('id')->all() : [];
        $imageIds = $product->exists && $request->filled('removed_images') ? $product->attachments()->pluck('id')->all() : [];
        if ($product->image) {
            $imageIds[] = WholesaleProduct::LEGACY_IMAGE_ID;
        }
        $skuRules = [];
        foreach (array_slice((array) $request->input('variants'), 0, 50, true) as $index => $variant) {
            if (! is_int($index) || ! is_array($variant)) {
                continue;
            }
            $id = (int) ($variant['id'] ?? 0);
            $skuRules["variants.{$index}.sku"] = [
                Rule::unique('wholesale_variants', 'sku')->ignore(in_array($id, $variantIds, true) ? $id : null),
            ];
        }
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'name_ar' => ['nullable', 'string', 'max:255'],
            'brand' => ['required', 'string', 'max:120'],
            'brand_ar' => ['nullable', 'string', 'max:120'],
            'category' => ['required', 'string', 'max:120'],
            'category_ar' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:16000'],
            'description_ar' => ['nullable', 'string', 'max:16000'],
            'variants' => ['required', 'array', 'list', 'min:1', 'max:50'],
            'variants.*' => ['required', 'array:id,sku,unit,carton_size,net_weight_grams,is_active,images'],
            'variants.*.sku' => ['required', 'string', 'max:64', 'distinct:ignore_case'],
            'variants.*.id' => ['nullable', 'integer', 'distinct', Rule::in($variantIds)],
            'variants.*.unit' => ['required', Rule::in([WholesaleVariant::PACK, WholesaleVariant::PIECE])],
            'variants.*.carton_size' => ['required', 'integer', 'between:1,1000000'],
            'variants.*.net_weight_grams' => ['nullable', 'integer', 'between:1,1000000'],
            'variants.*.is_active' => ['required', 'boolean'],
            ...$skuRules,
            'is_active' => ['required', 'boolean'],
            'image_mode' => ['sometimes', 'in:shared,variant'],
            'shared_images' => ['sometimes', 'array', 'list', 'max:20'],
            'shared_images.*' => ['required', 'image', 'max:4096'],
            'variants.*.images' => ['sometimes', 'array', 'list', 'max:20'],
            'variants.*.images.*' => ['required', 'image', 'max:4096'],
            'removed_images' => ['sometimes', 'array', 'list'],
            'removed_images.*' => ['required', 'integer', 'distinct', Rule::in($imageIds)],
            'image' => CatalogueImage::RULES,
            'remove_image' => ['sometimes', 'boolean'],
            ...$foodRules,
        ], attributes: [
            'variants.*.sku' => 'carton SKU',
            'variants.*.carton_size' => 'units per carton',
            'variants.*.net_weight_grams' => 'net weight per unit',
            'variants.*.is_active' => 'carton visibility',
            'variants.*.images.*' => 'carton image',
            'shared_images.*' => 'shared image',
            'removed_images.*' => 'image to remove',
        ]);

        if ($data['is_active'] && ! collect($data['variants'])->contains(fn ($variant) => (bool) $variant['is_active'])) {
            throw ValidationException::withMessages(['is_active' => 'Make at least one carton available before publishing this product.']);
        }

        $foodFields = array_keys($foodRules);
        $removed = array_map('intval', $data['removed_images'] ?? []);
        $storedPaths = [];

        try {
            SkuQrCodes::save(function (SkuQrCodes $codes) use ($product, $data, $foodFields, $request, $removed, &$storedPaths): void {
                CatalogueImage::save(
                    $product,
                    [
                        ...Arr::except($data, [...$foodFields, 'variants', 'image', 'remove_image', 'shared_images', 'removed_images']),
                        'food_information' => [
                            ...($product->food_information ?? []),
                            ...Arr::only($data, $foodFields),
                        ],
                    ],
                    $request->file('image'),
                    $request->boolean('remove_image') || in_array(WholesaleProduct::LEGACY_IMAGE_ID, $removed, true),
                    function (WholesaleProduct $saved) use ($data, $codes, $removed, &$storedPaths): void {
                        $this->removeImages($saved, $saved->attachments()->whereIn('id', $removed)->get());
                        $this->syncVariants($saved, $data['variants'], $codes, $storedPaths);
                        $this->appendImages($saved, $data['shared_images'] ?? [], $storedPaths, 'shared_images');
                    },
                );
            });
        } catch (Throwable $exception) {
            foreach ($storedPaths as $path) {
                if (! WholesaleProductAttachment::query()->useWritePdo()->where('path', $path)->exists()) {
                    CatalogueMedia::delete($path);
                }
            }

            throw $exception;
        }
    }

    /** @param list<array<string, mixed>> $variants */
    private function syncVariants(WholesaleProduct $product, array $variants, SkuQrCodes $codes, array &$storedPaths): void
    {
        $existing = $product->variants()->get()->keyBy('id');
        $kept = [];
        foreach ($variants as $index => $data) {
            $attributes = Arr::except($data, ['id', 'images']);
            $id = $data['id'] ?? null;
            $variant = $existing->get($id);
            if ($id !== null && $variant === null) {
                throw ValidationException::withMessages(['variants' => 'The carton variants changed. Reopen this product and try again.']);
            }

            $variant ??= $product->variants()->make();
            $variant->fill($attributes);
            $codes->prepare($variant, "variants.{$index}.sku");

            try {
                $variant->save();
            } catch (UniqueConstraintViolationException $exception) {
                if (in_array('sku', $exception->columns, true) || $exception->index === 'wholesale_variants_sku_unique') {
                    throw ValidationException::withMessages(["variants.{$index}.sku" => 'This wholesale SKU is already in use.']);
                }

                throw $exception;
            }
            $kept[] = $variant->id;
            $this->appendImages($product, $data['images'] ?? [], $storedPaths, "variants.{$index}.images", $variant->id);
        }

        $this->removeImages($product, $product->attachments()->whereNotNull('wholesale_variant_id')->whereNotIn('wholesale_variant_id', $kept)->get());
        foreach ($existing->except($kept) as $removed) {
            SkuQrCodes::retire($removed);
        }
        $product->variants()->whereNotIn('id', $kept)->delete();
    }

    private function appendImages(WholesaleProduct $product, array $files, array &$storedPaths, string $field, ?int $variantId = null): void
    {
        foreach ($files as $file) {
            $storedPaths[] = $path = CatalogueMedia::store($product, $file, $field);
            $product->attachments()->create(['wholesale_variant_id' => $variantId, 'path' => $path]);
        }
    }

    private function removeImages(WholesaleProduct $product, iterable $images): void
    {
        foreach ($images as $image) {
            $image->delete();
            CatalogueImage::deleteAfterCommit($product, $image->path);
        }
    }
}
