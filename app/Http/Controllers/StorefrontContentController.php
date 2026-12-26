<?php

namespace App\Http\Controllers;

use App\Homepage\Catalogue;
use App\Models\Collection;
use App\Models\MegaMenu;
use App\Models\ProductVariant;
use App\Support\StorefrontContent;
use App\Support\StorefrontLocale;
use App\Support\StorefrontNavigation;
use App\Support\StorefrontPages;
use App\Wholesale\WholesaleCatalogue;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StorefrontContentController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $language = StorefrontLocale::language();
        $menu = MegaMenu::settings();
        $preview = $request->routeIs('admin.page-preview-data');
        $catalogueMenu = StorefrontNavigation::catalogueTabs();

        return response()->json([
            'language' => $language,
            'copy' => (object) StorefrontContent::dictionary($language),
            'megaMenu' => $menu?->enabled ? $menu->tabs : $catalogueMenu,
            ...($preview || $menu?->enabled ? ['catalogueMenu' => $catalogueMenu] : []),
            ...StorefrontPages::storeData($language),
            ...($request->routeIs('admin.page-preview-data') && $request->boolean('wholesale')
                ? ['wholesaleGroups' => WholesaleCatalogue::groups()] : []),
            ...($request->boolean('catalogue') ? [
                'catalogue' => $this->catalogue(),
                'collections' => Collection::query()->where('is_active', true)
                    ->with(['products:id', 'brands:id'])->orderBy('sort_order')->orderBy('id')->get()
                    ->map(fn (Collection $collection) => [
                        'id' => $collection->slug,
                        'title' => StorefrontLocale::text($collection, 'name'),
                        'description' => StorefrontLocale::text($collection, 'description'),
                        'productIds' => $collection->products->modelKeys(),
                        'brandIds' => $collection->brands->modelKeys(),
                    ]),
            ] : []),
        ], headers: ['Cache-Control' => 'private, no-store']);
    }

    private function catalogue(): array
    {
        $groups = json_decode(file_get_contents(resource_path('commerce/frontend/src/catalogue.json')), true, flags: JSON_THROW_ON_ERROR);
        $skus = collect($groups)->pluck('products')->collapse()->pluck('sku');

        return ProductVariant::query()->where(fn ($variants) => $variants->whereIn('sku', $skus)
            ->orWhere(fn ($active) => $active->where('is_active', true)
                ->whereHas('product', fn ($products) => $products->where('is_active', true))))
            ->addSelect(['photo' => Catalogue::variantPhotoPath()])
            ->with(['product.brand', 'product.category'])
            ->get()->mapWithKeys(function (ProductVariant $variant) {
                $product = $variant->product;
                $pack = WholesaleCatalogue::carton($variant->carton_size, $variant->net_weight_grams, $variant->retail_unit);

                return [$variant->sku => [
                    'active' => $variant->is_active && $product->is_active,
                    'isDefault' => $variant->is_default,
                    'id' => $product->id,
                    'brandId' => $product->brand_id,
                    'categoryId' => $product->category_id,
                    'name' => StorefrontLocale::text($product, 'name'),
                    'variant' => StorefrontLocale::text($variant, 'name'),
                    ...Catalogue::retailPack($variant),
                    'brand' => StorefrontLocale::text($product->brand, 'name'),
                    'brandDescription' => StorefrontLocale::text($product->brand, 'description'),
                    'brandKey' => $product->brand?->name,
                    'category' => StorefrontLocale::text($product->category, 'name'),
                    'description' => StorefrontLocale::text($product, 'description'),
                    'useCases' => StorefrontLocale::text($product, 'use_cases'),
                    'foodInformation' => $product->foodInformation(localized: true),
                    'image' => $variant->photo ? get_file_asset($variant->photo) : null,
                    'pack' => $variant->carton_size > 0 ? $pack['pack'] : StorefrontLocale::text($variant, 'name', ''),
                    'weight' => $pack['weight'],
                ]];
            })->all();
    }
}
