<?php

namespace App\Http\Controllers\Admin;

use App\Actions\CatalogueImage;
use App\Homepage\Catalogue;
use App\Http\Controllers\Controller;
use App\Models\Collection;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class CollectionController extends Controller
{
    public function index(): Response
    {
        $brandCollectionsAvailable = Schema::hasTable('collection_brands');
        $collections = Catalogue::query('collections', activeOnly: false)
            ->with('products:id,name')
            ->when($brandCollectionsAvailable, fn ($query) => $query->with('brands:id,name'))
            ->orderBy('sort_order')->orderBy('name')->get();

        return Inertia::render('admin/collections', [
            'brandCollectionsAvailable' => $brandCollectionsAvailable,
            'collections' => $collections->map(fn (Collection $collection) => [
                ...$collection->except(['photo', 'brand_photo', 'member_photo']),
                'type' => $collection->type ?? 'product',
                'brands' => $brandCollectionsAvailable ? $collection->brands : [],
                'products' => $collection->products,
                'catalogue_image_path' => Catalogue::fallbackImage($collection),
            ]),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        return $this->saveCollection($request, new Collection);
    }

    public function update(Request $request, Collection $collection): RedirectResponse
    {
        return $this->saveCollection($request, $collection);
    }

    private function saveCollection(Request $request, Collection $collection): RedirectResponse
    {
        $brandCollectionsAvailable = Schema::hasTable('collection_brands');
        $creating = ! $collection->exists;
        $type = $creating ? $request->input('type', 'product') : ($collection->type ?? 'product');
        $brands = $type === 'brand';
        $members = $brands ? 'brand_ids' : 'product_ids';
        $otherMembers = $brands ? 'product_ids' : 'brand_ids';
        $slug = Rule::unique('collections', 'slug');
        if (! $creating) {
            $slug->ignore($collection);
        }
        $request->mergeIfMissing(['type' => $type]);
        if (! $request->filled('slug') && is_string($request->input('name'))) {
            $request->merge(['slug' => Str::slug($request->input('name'))]);
        }
        $validated = $request->validate([
            'type' => ['required', Rule::in($creating && $brandCollectionsAvailable ? ['product', 'brand'] : [$collection->type ?? 'product'])],
            'name' => ['required', 'string', 'max:150'],
            'name_ar' => ['nullable', 'string', 'max:200'],
            'description_ar' => ['nullable', 'string'],
            'slug' => ['required', 'string', 'max:160', $slug],
            'description' => ['nullable', 'string'],
            'is_active' => ['boolean'],
            'sort_order' => ['integer', 'min:0'],
            'image' => CatalogueImage::RULES,
            'remove_image' => ['sometimes', 'boolean'],
            $members => ['array'],
            "{$members}.*" => ['integer', 'distinct', $brands ? 'exists:brands,id' : 'exists:products,id'],
            $otherMembers => ['prohibited'],
        ]);

        $sync = [];
        foreach (array_values($validated[$members] ?? []) as $index => $id) {
            $sync[$id] = ['sort_order' => $index + 1];
        }

        CatalogueImage::save(
            $collection,
            [
                ...($brandCollectionsAvailable ? ['type' => $validated['type']] : []),
                'name' => $validated['name'],
                ...Arr::only($validated, ['name_ar', 'description_ar']),
                'slug' => $validated['slug'],
                'description' => $validated['description'] ?? null,
                'is_active' => $validated['is_active'] ?? true,
                'sort_order' => $validated['sort_order'] ?? 0,
            ],
            $request->file('image'),
            $request->boolean('remove_image'),
            fn (Collection $saved) => ($brands ? $saved->brands() : $saved->products())->sync($sync),
        );

        return back()->with('success', $creating ? 'Collection created.' : 'Collection updated.');
    }

    public function destroy(Collection $collection): RedirectResponse
    {
        DB::transaction(function () use ($collection): void {
            $entry = Collection::query()->lockForUpdate()->findOrFail($collection->id);
            $entry->delete();
            CatalogueImage::deleteAfterCommit($entry, $entry->image);
        });

        return back()->with('success', 'Collection deleted.');
    }
}
