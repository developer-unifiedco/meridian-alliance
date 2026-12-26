<?php

namespace App\Http\Controllers\Admin;

use App\Actions\CatalogueImage;
use App\Http\Controllers\Controller;
use App\Models\Brand;
use App\Models\ProductAttachment;
use App\Models\ProductVariant;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Arr;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class BrandController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->string('search'));

        $brands = Brand::query()
            ->with('catalogueImage')
            ->withCount('products')
            ->when($search !== '', fn ($q) => $q->where('name', 'ilike', "%{$search}%"))
            ->orderBy('sort_order')
            ->orderBy('name')
            ->paginate(24)
            ->withQueryString();

        return Inertia::render('admin/brands', [
            'brands' => $brands,
            'filters' => [
                'search' => $search,
            ],
        ]);
    }

    public function show(Brand $brand): Response
    {
        $products = $brand->products()
            ->select(['id', 'name', 'category_id'])
            ->addSelect([
                'image_path' => ProductAttachment::query()->select('path')->whereColumn('product_id', 'products.id')
                    ->orderByDesc('is_primary')->orderBy('sort_order')->orderBy('id')->limit(1),
                'sku' => ProductVariant::query()->select('sku')->whereColumn('product_id', 'products.id')
                    ->orderByDesc('is_default')->orderBy('sort_order')->orderBy('id')->limit(1),
            ])
            ->with(['category:id,name,parent_id', 'category.parent:id,name'])
            ->withSum('stocks as units_left', 'quantity')
            ->withCasts(['units_left' => 'integer'])
            ->orderBy('name')
            ->orderBy('id')
            ->paginate(24);

        return Inertia::render('admin/brand-show', [
            'brand' => $brand->load('catalogueImage'),
            'products' => $products,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->saveBrand($request, new Brand);

        return back()->with('success', 'Brand created.');
    }

    public function update(Request $request, Brand $brand): RedirectResponse
    {
        $this->saveBrand($request, $brand);

        return back()->with('success', 'Brand updated.');
    }

    private function saveBrand(Request $request, Brand $brand): void
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('brands', 'name')->ignore($brand)],
            'name_ar' => ['nullable', 'string', 'max:200'],
            'description' => ['nullable', 'string'],
            'description_ar' => ['nullable', 'string'],
            'slug' => ['nullable', 'string', 'max:140', Rule::unique('brands', 'slug')->ignore($brand)],
            'is_featured' => ['boolean'],
            'is_active' => ['boolean'],
            'sort_order' => ['integer', 'min:0'],
            'image' => CatalogueImage::RULES,
            'remove_image' => ['sometimes', 'boolean'],
        ]);

        CatalogueImage::save($brand, [
            'name' => $validated['name'],
            ...Arr::only($validated, ['name_ar', 'description', 'description_ar']),
            'slug' => $validated['slug'] ?? Str::slug($validated['name']),
            'is_featured' => $validated['is_featured'] ?? false,
            'is_active' => $validated['is_active'] ?? true,
            'sort_order' => $validated['sort_order'] ?? 0,
        ], $request->file('image'), $request->boolean('remove_image'));
    }

    public function destroy(Brand $brand): RedirectResponse
    {
        return DB::transaction(function () use ($brand) {
            $brand = Brand::query()->lockForUpdate()->findOrFail($brand->id);
            if ($brand->products()->exists()) {
                return back()->withErrors(['brand' => 'Cannot delete a brand that still has products assigned.']);
            }

            $brand->delete();
            CatalogueImage::deleteAfterCommit($brand, $brand->logo);

            return back()->with('success', 'Brand deleted.');
        });
    }

}
