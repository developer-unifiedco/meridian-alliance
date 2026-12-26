<?php

namespace App\Http\Controllers\Admin;

use App\Actions\CatalogueImage;
use App\Chatbot\QueueProductEmbeddings;
use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductAttachment;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Arr;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class CategoryController extends Controller
{
    public function index(): Response
    {
        $categories = Category::query()
            ->addSelect(['catalogue_image_path' => ProductAttachment::query()
                ->select('product_attachments.path')
                ->join('products', 'products.id', '=', 'product_attachments.product_id')
                ->join('categories as product_categories', 'product_categories.id', '=', 'products.category_id')
                ->where(fn ($query) => $query->whereColumn('product_categories.id', 'categories.id')
                    ->orWhereColumn('product_categories.parent_id', 'categories.id'))
                ->orderByDesc('product_attachments.is_primary')
                ->orderBy('products.id')
                ->orderBy('product_attachments.sort_order')
                ->orderBy('product_attachments.id')
                ->limit(1),
            ])
            ->with('parent:id,name')
            ->withCount(['products', 'children'])
            ->orderByRaw('parent_id IS NOT NULL')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return Inertia::render('admin/categories', [
            'categories' => $categories,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->saveCategory($request, new Category);

        return back()->with('success', 'Category created.');
    }

    public function update(Request $request, Category $category): RedirectResponse
    {
        $this->saveCategory($request, $category);

        return back()->with('success', 'Category updated.');
    }

    private function saveCategory(Request $request, Category $category): void
    {
        $validated = $request->validate([
            'parent_id' => [
                'nullable',
                'integer',
                'exists:categories,id',
                Rule::notIn($category->exists ? [$category->id] : []),
            ],
            'name' => ['required', 'string', 'max:120'],
            'name_ar' => ['nullable', 'string', 'max:200'],
            'description' => ['nullable', 'string'],
            'description_ar' => ['nullable', 'string'],
            'slug' => ['nullable', 'string', 'max:140', Rule::unique('categories', 'slug')->ignore($category)],
            'is_active' => ['boolean'],
            'sort_order' => ['integer', 'min:0'],
            'image' => CatalogueImage::RULES,
            'remove_image' => ['sometimes', 'boolean'],
        ]);

        CatalogueImage::save($category, [
            'parent_id' => $validated['parent_id'] ?? null,
            'name' => $validated['name'],
            ...Arr::only($validated, ['name_ar', 'description', 'description_ar']),
            'slug' => ($validated['slug'] ?? '') !== '' ? $validated['slug'] : Str::slug($validated['name']),
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'sort_order' => (int) ($validated['sort_order'] ?? 0),
        ], $request->file('image'), $request->boolean('remove_image'));
    }

    public function destroy(Category $category, QueueProductEmbeddings $embeddings): RedirectResponse
    {
        return DB::transaction(function () use ($category, $embeddings) {
            $category = Category::query()->lockForUpdate()->findOrFail($category->id);
            if ($category->products()->exists()) {
                return back()->withErrors([
                    'category' => 'Cannot delete a category that still has products assigned.',
                ]);
            }

            $childIds = $category->children()->pluck('id');
            $category->delete();

            if ($childIds->isNotEmpty()) {
                $embeddings->afterCommit(Product::query()->whereIn('category_id', $childIds));
            }
            CatalogueImage::deleteAfterCommit($category, $category->image);

            return back()->with('success', 'Category deleted.');
        });
    }
}
