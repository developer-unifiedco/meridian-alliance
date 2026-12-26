<?php

namespace App\Models;

use App\Catalogue\FoodInformation;
use App\Support\StorefrontLocale;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

#[Fillable([
    'brand_id',
    'category_id',
    'name',
    'name_ar', 'description_ar', 'flavour_ar', 'ingredients_ar', 'allergens_ar', 'nutrition_facts_ar',
    'shelf_life_ar', 'origin_ar', 'storage_instructions_ar', 'use_cases_ar', 'search_aliases_ar', 'badge_ar',
    'slug',
    'description',
    'flavour',
    'ingredients',
    'allergens',
    'nutrition_facts',
    'shelf_life',
    'origin_country_code',
    'storage_instructions',
    'use_cases',
    'search_aliases',
    'badge',
    'is_active',
    'is_featured',
    'image_mode',
])]
class Product extends Model
{
    public const string IMAGES_SHARED = 'shared';

    public const string IMAGES_BY_VARIANT = 'variant';

    public const array FOOD_FIELDS = [
        'flavour', 'ingredients', 'allergens', 'nutrition_facts', 'shelf_life', 'origin_country_code', 'storage_instructions',
    ];

    protected $hidden = [
        'embedding', 'embedding_hash', 'embedded_at', 'search_tsv',
        'scent_family_id', 'top_note', 'heart_note', 'base_note', 'concern',
    ];

    public function hasEmbeddingFor(string $hash): bool
    {
        return $this->embedding !== null && $this->embedding_hash === $hash;
    }

    /** @return array<string, string> */
    public function foodInformation(bool $localized = false): array
    {
        return FoodInformation::display($this->getAttributes(), $localized);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'is_featured' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<Brand, $this>
     */
    public function brand(): BelongsTo
    {
        return $this->belongsTo(Brand::class);
    }

    /**
     * @return BelongsTo<Category, $this>
     */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    /**
     * @return HasMany<ProductVariant, $this>
     */
    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }

    /** @return HasMany<ProductMarket, $this> */
    public function markets(): HasMany
    {
        return $this->hasMany(ProductMarket::class);
    }

    /** @param Builder<Product> $query */
    #[Scope]
    protected function listedIn(Builder $query, ?string $countryCode): void
    {
        $query->where('products.is_active', true)
            ->whereHas('markets', fn ($markets) => $markets->where('country_code', $countryCode)->where('is_active', true))
            ->whereHas('variants', fn ($variants) => $variants->pricedIn($countryCode));
    }

    /** @param Builder<Product> $query */
    #[Scope]
    protected function orderByCatalogueName(Builder $query, string $sort): void
    {
        $name = StorefrontLocale::language() === 'ar'
            ? "coalesce(nullif(trim(products.name_ar), ''), products.name)"
            : 'products.name';

        $query->orderByRaw('lower('.$name.') '.($sort === 'za' ? 'desc' : 'asc'));
    }

    /** @param Builder<Product> $query */
    #[Scope]
    protected function catalogueSearch(Builder $query, string $search, ?string $countryCode, bool $listedOnly = true): void
    {
        $matchColumns = static function (Builder $match, array $columns, string $pattern): void {
            $first = array_shift($columns);
            $match->whereRaw("lower({$first}) like lower(?) escape '!'", [$pattern]);
            foreach ($columns as $column) {
                $match->orWhereRaw("lower({$column}) like lower(?) escape '!'", [$pattern]);
            }
        };

        foreach (preg_split('/\s+/u', trim($search), -1, PREG_SPLIT_NO_EMPTY) ?: [] as $term) {
            $pattern = '%'.strtr($term, ['!' => '!!', '_' => '!_', '%' => '!%']).'%';
            $query->where(function (Builder $match) use ($countryCode, $listedOnly, $matchColumns, $pattern) {
                $matchColumns($match, ['products.name', 'products.name_ar', 'products.search_aliases', 'products.search_aliases_ar'], $pattern);
                $match->orWhereHas('brand', fn ($brand) => $matchColumns($brand, ['name', 'name_ar'], $pattern))
                    ->orWhereHas('category', function ($category) use ($matchColumns, $pattern) {
                        $category->where(function ($names) use ($matchColumns, $pattern) {
                            $matchColumns($names, ['name', 'name_ar'], $pattern);
                            $names->orWhereHas('parent', fn ($parent) => $matchColumns($parent, ['name', 'name_ar'], $pattern));
                        });
                    })
                    ->orWhereHas('variants', function ($variants) use ($countryCode, $listedOnly, $matchColumns, $pattern) {
                        $variants->when($listedOnly, fn ($priced) => $priced->pricedIn($countryCode), fn ($active) => $active->where('is_active', true))
                            ->where(fn ($fields) => $matchColumns($fields, ['name', 'name_ar', 'sku', 'barcode'], $pattern));
                    });
            });
        }
    }

    /**
     * @return HasManyThrough<Stock, ProductVariant, $this>
     */
    public function stocks(): HasManyThrough
    {
        return $this->hasManyThrough(Stock::class, ProductVariant::class);
    }

    /**
     * @return HasMany<ProductAttachment, $this>
     */
    public function attachments(): HasMany
    {
        return $this->hasMany(ProductAttachment::class);
    }

    /**
     * @return BelongsToMany<Collection, $this>
     */
    public function collections(): BelongsToMany
    {
        return $this->belongsToMany(Collection::class, 'collection_products')
            ->withPivot('sort_order')
            ->withTimestamps();
    }
}
