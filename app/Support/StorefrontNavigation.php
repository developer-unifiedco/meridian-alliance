<?php

namespace App\Support;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Collection;

final class StorefrontNavigation
{
    public static function catalogueTabs(): array
    {
        return collect([
            'brands' => [Brand::class, 'Brands', 'العلامات التجارية', 'All brands', 'جميع العلامات التجارية'],
            'categories' => [Category::class, 'Categories', 'الفئات', 'All categories', 'جميع الفئات'],
            'collections' => [Collection::class, 'Collections', 'التشكيلات', 'All collections', 'جميع التشكيلات'],
        ])->map(function (array $directory, string $source): array {
            [$model, $label, $labelAr, $overview, $overviewAr] = $directory;
            $links = $model::query()->where('is_active', true)->orderBy('sort_order')
                ->orderBy('name')->orderBy('id')->limit(12)->get(['id', 'name', 'name_ar'])
                ->map(fn ($record) => [
                    'id' => $source.'-'.$record->id,
                    'label' => $record->name,
                    'labelAr' => $record->name_ar,
                    'href' => route('discover', ['source' => $source, 'id' => $record->id], false),
                ])->all();

            return [
                'id' => $source,
                'label' => $label,
                'labelAr' => $labelAr,
                'href' => route('catalogue.directory', ['source' => $source], false),
                'overviewLabel' => $overview,
                'overviewLabelAr' => $overviewAr,
                'columns' => $links ? [[
                    'id' => $source.'-directory',
                    'title' => $label,
                    'titleAr' => $labelAr,
                    'links' => $links,
                ]] : [],
                'promo' => null,
                'footerText' => '',
                'footerLink' => null,
            ];
        })->values()->all();
    }
}
