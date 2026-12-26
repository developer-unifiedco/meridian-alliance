<?php

namespace App\Http\Controllers\Admin;

use App\Actions\CatalogueImage;
use App\Http\Controllers\Controller;
use App\Http\Controllers\MeridianHomepageController;
use App\Models\Collection;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\WholesaleProduct;
use App\Support\RangeShowcase;
use App\Support\StorefrontContent;
use App\Support\StorefrontPages;
use App\Wholesale\WholesaleCatalogue;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as HttpResponse;
use Throwable;

class PageManagementController extends Controller
{
    public function edit(string $page): Response
    {
        $state = StorefrontPages::content()[$page];
        $props = [
            'page' => $page,
            ...$state,
            'fields' => StorefrontPages::copyFields()->filter(fn (array $entry) => $page === 'home'
                ? array_diff(array_keys($entry['sections']), ['navigation', 'shop']) !== []
                : isset($entry['sections'][$page]))->values(),
        ];

        if ($page === 'home') {
            $props['showcaseUploadLimits'] = [
                'files' => (int) ini_get('max_file_uploads'),
                'fileBytes' => min(2048 * 1024, ini_parse_quantity(ini_get('upload_max_filesize') ?: '2M') ?: PHP_INT_MAX),
                'postBytes' => ini_parse_quantity(ini_get('post_max_size') ?: '0'),
            ];
            $defaults = $this->defaultProducts();
            $sections = collect($state['settings']['sections']);
            $ids = $sections->where('type', '!=', 'wholesale-preview')->pluck('productIds')
                ->merge(collect($defaults)->except('wholesale-preview'))->flatten()->filter()->unique();
            $props['defaultProducts'] = $defaults;
            $props['productLabels'] = (object) Product::query()->whereKey($ids->all())->pluck('name', 'id')->all();
            $wholesale = $sections->firstWhere('id', 'wholesale-preview');
            $wholesaleIds = $wholesale['productIds'] ?? $defaults['wholesale-preview'];
            $props['wholesaleLabels'] = (object) WholesaleProduct::query()->whereKey($wholesaleIds)->pluck('name', 'id')->all();
        }
        if ($page === 'shop') {
            $props['collections'] = Collection::query()->where('is_active', true)
                ->orderBy('sort_order')->orderBy('id')->get(['slug', 'name'])
                ->map(fn (Collection $collection) => ['value' => $collection->slug, 'label' => $collection->name]);
        }

        return Inertia::render('admin/page-management', $props);
    }

    public function update(Request $request, string $page): RedirectResponse
    {
        if ($page === 'home' && $request->has('content')) {
            $request->validate(['content' => ['required', 'json', 'max:1000000']]);
            $request->merge(['settings' => json_decode($request->input('content'), true, flags: JSON_THROW_ON_ERROR)]);
        }
        $text = ['nullable', 'string', 'max:200'];
        $fields = match ($page) {
            'home' => [
                'settings' => ['required', 'array:sections,fixed'],
                'settings.sections' => ['required', 'array', 'list', 'max:30'],
                'settings.fixed' => ['required', 'array', 'list', 'size:2'],
                'uploads' => ['sometimes', 'array', 'max:160'],
                'uploads.*' => ['required', ...CatalogueImage::RULES],
                ...$this->sectionRules('settings.sections'),
                ...$this->sectionRules('settings.fixed'),
            ],
            'shop' => [
                'settings' => ['required', 'array:title,titleAr,collections,filters,copy'],
                'settings.title' => ['required', 'string', 'max:200'],
                'settings.titleAr' => $text,
                'settings.collections' => ['present', 'nullable', 'array', 'list', 'max:50'],
                'settings.collections.*' => ['required', 'string', 'max:200', 'distinct', 'exists:collections,slug'],
                'settings.filters' => ['present', 'array', 'list', 'max:4'],
                'settings.filters.*' => ['required', 'distinct', Rule::in(['q', 'category', 'brand', 'sort'])],
                'settings.copy' => ['present', 'array', 'max:100'],
            ],
            'navigation' => [
                'settings' => ['required', 'array:links,copy'],
                'settings.links' => ['present', 'nullable', 'array', 'list', 'max:10'],
                'settings.links.*' => ['required', 'array:id,label,labelAr,href'],
                'settings.links.*.id' => ['required', 'string', 'distinct', 'max:80', 'regex:/\A[a-z0-9-]+\z/'],
                'settings.links.*.label' => ['required', 'string', 'max:120'],
                'settings.links.*.labelAr' => ['nullable', 'string', 'max:120'],
                'settings.links.*.href' => ['required', 'string', 'max:1000', 'regex:~\A(?:/(?![/\\\\])[^\x00-\x20\\\\]*|https://[^\x00-\x20\\\\]+)\z~'],
                'settings.copy' => ['present', 'array', 'max:150'],
            ],
        };
        $data = $request->validate(['revision' => ['required', 'integer', 'min:0'], ...$fields]);
        $settings = $data['settings'];
        $sources = StorefrontContent::sources();
        if ($page === 'home') {
            $definitions = StorefrontPages::catalogue();
            $builtIn = collect($definitions['sections'])->keyBy('id');
            $fixed = collect($definitions['fixedSections'])->keyBy('id');
            foreach (['sections' => $builtIn, 'fixed' => $fixed] as $group => $required) {
                $ids = collect($settings[$group])->pluck('id');
                if ($required->keys()->diff($ids)->isNotEmpty()) {
                    throw ValidationException::withMessages(['settings.'.$group => 'Keep the built-in sections in the page. Use Hide section to remove one from view.']);
                }
                foreach ($settings[$group] as &$section) {
                    $original = $required->get($section['id']);
                    $canAdd = $group === 'sections' && $section['type'] === 'products' && str_starts_with($section['id'], 'products-');
                    if ($original ? $original['type'] !== $section['type'] : ! $canAdd) {
                        throw ValidationException::withMessages(['settings.'.$group => 'Choose a valid page section.']);
                    }
                    $canChooseProducts = in_array($section['type'], ['products', 'range', 'wholesale-preview'], true);
                    if (! $canChooseProducts) {
                        $section['productIds'] = null;
                    }
                    if (! $original && ($section['title'] ?? '') === '') {
                        throw ValidationException::withMessages(['settings.'.$group => 'Give each new product section a title.']);
                    }
                    if (! $original && $section['visible'] && empty($section['productIds'])) {
                        throw ValidationException::withMessages(['settings.'.$group => 'Choose at least one product for each new section you want to show.']);
                    }
                    if ($section['productIds'] !== null) {
                        $section['productIds'] = array_values(array_unique(array_map('intval', $section['productIds'])));
                        $model = $section['type'] === 'wholesale-preview' ? WholesaleProduct::class : Product::class;
                        if ($model::query()->whereKey($section['productIds'])->count() !== count($section['productIds'])) {
                            throw ValidationException::withMessages(['settings.'.$group => 'Remove any deleted products from the section before publishing.']);
                        }
                    }
                    $section['title'] ??= '';
                    $section['titleAr'] ??= '';
                    $section['copy'] = $this->validatedCopy($section['copy'], $section['type'], $sources);
                    if ($section['id'] === 'range' && isset($section['showcase'])) {
                        $section['showcase'] = RangeShowcase::validate($section['showcase']);
                    } else {
                        unset($section['showcase']);
                    }
                }
                unset($section);
            }
        } else {
            $settings['copy'] = $this->validatedCopy($settings['copy'], $page, $sources);
            if ($page === 'shop') {
                $settings['titleAr'] ??= '';
            }
        }

        $created = [];
        try {
            $obsolete = DB::transaction(function () use ($request, $page, $settings, &$created): array {
                DB::table('storefront_pages')->insertOrIgnore([
                    'page' => $page, 'revision' => 0, 'settings' => json_encode(StorefrontPages::defaults($page), JSON_THROW_ON_ERROR),
                    'created_at' => now(), 'updated_at' => now(),
                ]);
                $record = DB::table('storefront_pages')->where('page', $page)->lockForUpdate()->first();
                if ((int) $record->revision !== $request->integer('revision')) {
                    throw ValidationException::withMessages(['revision' => 'Someone else saved this page. Reload it before making more changes.']);
                }
                $previous = [];
                $showcase = [];
                if ($page === 'home') {
                    $previous = RangeShowcase::fromPage(json_decode($record->settings, true, flags: JSON_THROW_ON_ERROR));
                    foreach ($settings['sections'] as &$section) {
                        if ($section['id'] === 'range' && isset($section['showcase'])) {
                            $section['showcase'] = $showcase = RangeShowcase::storeImages($section['showcase'], $previous, $request, $created);
                        }
                    }
                    unset($section);
                }
                DB::table('storefront_pages')->where('page', $page)->update([
                    'settings' => json_encode($settings, JSON_THROW_ON_ERROR),
                    'revision' => $record->revision + 1,
                    'updated_at' => now(),
                ]);

                return array_diff(RangeShowcase::imagePaths($previous), RangeShowcase::imagePaths($showcase));
            });
        } catch (Throwable $exception) {
            RangeShowcase::deleteImages($created);
            throw $exception;
        }
        if ($obsolete) {
            DB::afterCommit(fn () => RangeShowcase::deleteImages($obsolete));
        }

        return to_route('admin.page-management.edit', ['page' => $page])->with('success', 'Page changes published.');
    }

    public function preview(Request $request, string $page): HttpResponse
    {
        $response = (new MeridianHomepageController)($request);
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');
        $response->headers->set('Cache-Control', 'private, no-store');
        $response->headers->set('X-Frame-Options', 'SAMEORIGIN');

        return $response;
    }

    private function sectionRules(string $prefix): array
    {
        return [
            $prefix.'.*' => ['required', 'array:id,type,visible,title,titleAr,productIds,copy,showcase'],
            $prefix.'.*.id' => ['required', 'string', 'max:80', 'distinct', 'regex:/\A[a-z0-9-]+\z/'],
            $prefix.'.*.type' => ['required', 'string', 'max:40'],
            $prefix.'.*.visible' => ['required', 'boolean'],
            $prefix.'.*.title' => ['nullable', 'string', 'max:200'],
            $prefix.'.*.titleAr' => ['nullable', 'string', 'max:200'],
            $prefix.'.*.productIds' => ['present', 'nullable', 'array', 'list', 'max:24'],
            $prefix.'.*.productIds.*' => ['required', 'integer', 'min:1'],
            $prefix.'.*.copy' => ['present', 'array', 'max:100'],
            $prefix.'.*.showcase' => ['sometimes', 'array'],
        ];
    }

    private function validatedCopy(array $copy, string $scope, \Illuminate\Support\Collection $sources): object
    {
        foreach ($copy as $key => $entry) {
            if (! isset($sources->get($key)['sections'][$scope]) || ! is_array($entry) || array_diff(array_keys($entry), ['en', 'ar'])) {
                throw ValidationException::withMessages(['copy' => 'Choose a text field that belongs to this section.']);
            }
            foreach (['en', 'ar'] as $language) {
                $value = $entry[$language] ?? '';
                if (! is_string($value) || mb_strlen($value) > 2000) {
                    throw ValidationException::withMessages(['copy' => 'Keep each text field under 2,000 characters.']);
                }
                $copy[$key][$language] = $value;
            }
        }

        return (object) $copy;
    }

    private function defaultProducts(): array
    {
        $groups = collect(json_decode(file_get_contents(resource_path('commerce/frontend/src/catalogue.json')), true, flags: JSON_THROW_ON_ERROR));
        $ids = ProductVariant::query()->whereIn('sku', $groups->pluck('products')->collapse()->pluck('sku'))
            ->where('is_active', true)->whereHas('product', fn ($products) => $products->where('is_active', true))->pluck('product_id', 'sku');
        $rows = $groups->mapWithKeys(fn (array $group) => [$group['id'] => collect($group['products'])
            ->map(fn (array $product) => $ids->get($product['sku']))->filter()->unique()->values()->all()]);

        return [
            'milk-candies' => $rows->get('milk-candies', []),
            'fruit-jellies' => $rows->get('fruit-jellies', []),
            'pralines' => [...$rows->get('parkur-mini', []), ...$rows->get('pralines', [])],
            'range' => $rows->flatten()->unique()->values()->all(),
            'wholesale-preview' => collect(WholesaleCatalogue::groups())->pluck('products')->collapse()->pluck('productId')->unique()->take(4)->values()->all(),
        ];
    }
}
