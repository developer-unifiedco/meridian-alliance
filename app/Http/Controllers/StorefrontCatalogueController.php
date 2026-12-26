<?php

namespace App\Http\Controllers;

use App\Homepage\Catalogue;
use App\Inventory\RetailAvailability;
use App\Models\MegaMenu;
use App\Support\ShoppingCountry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class StorefrontCatalogueController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $market = ShoppingCountry::fromRequest($request);
        $productRecords = Catalogue::query('products', market: $market)
            ->with('category.parent:id,name,name_ar')
            ->orderByDesc('is_featured')->orderBy('name')->orderBy('id')->get();
        RetailAvailability::loadForCards($productRecords, $market->current);
        $products = $productRecords->map(fn ($product) => [
            ...Catalogue::shoppingProduct($product),
            'featured' => $product->is_featured,
            'searchText' => collect([
                $product->name, $product->name_ar, $product->search_aliases, $product->search_aliases_ar,
                $product->brand?->name, $product->brand?->name_ar,
                $product->category?->name, $product->category?->name_ar,
                $product->category?->parent?->name, $product->category?->parent?->name_ar,
                ...$product->variants->flatMap(fn ($variant) => [$variant->sku, $variant->barcode, $variant->name, $variant->name_ar]),
            ])->filter()->implode(' '),
        ]);

        $groups = [];
        $productsByBrand = $productRecords->groupBy('brand_id')->map(fn ($records) => $records->modelKeys());
        foreach (['categories', 'brands', 'collections'] as $source) {
            $query = Catalogue::query($source, market: $market)->orderBy('sort_order')->orderBy('name')->orderBy('id');
            if ($source === 'collections') {
                $query->with(['products' => fn ($q) => $q->select('products.id')
                    ->listedIn($market->current?->code)]);
                if (Schema::hasTable('collection_brands')) {
                    $query->with(['brands' => fn ($q) => $q->select('brands.id')->where('brands.is_active', true)]);
                }
            }
            $groups[$source] = $query->get()->map(function ($record) use ($source, $productsByBrand) {
                $card = [...Catalogue::card($source, $record), 'slug' => $record->slug];
                if ($source === 'collections') {
                    $ids = $record->type === 'brand' && $record->relationLoaded('brands')
                        ? $record->brands->flatMap(fn ($brand) => $productsByBrand->get($brand->id, []))
                        : $record->products->pluck('id');
                    $card['productIds'] = $ids->unique()->map(fn ($id) => 'catalogue:'.$id)->values();
                } elseif ($source === 'categories') {
                    $card['parentId'] = $record->parent_id === null ? null : (string) $record->parent_id;
                } else {
                    $card['featured'] = $record->is_featured;
                }

                return $card;
            });
        }

        $menu = MegaMenu::settings();

        return response()->json([
            'products' => $products,
            'countryCode' => $market->current?->code,
            'currency' => $market->current?->currency_code,
            ...$groups,
            ...($menu?->enabled && $menu->tabs ? ['megaMenu' => $menu->tabs] : []),
        ], headers: ['Cache-Control' => 'private, no-store']);
    }
}
