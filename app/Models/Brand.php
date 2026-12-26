<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOneThrough;

#[Fillable(['name', 'name_ar', 'description', 'description_ar', 'slug', 'logo', 'is_featured', 'is_active', 'sort_order'])]
class Brand extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_featured' => 'boolean',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    /**
     * @return HasMany<Product, $this>
     */
    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    /**
     * @return HasOneThrough<ProductAttachment, Product, $this>
     */
    public function catalogueImage(): HasOneThrough
    {
        return $this->hasOneThrough(ProductAttachment::class, Product::class)
            ->select('product_attachments.path')
            ->orderByDesc('product_attachments.is_primary')
            ->orderBy('products.id')
            ->orderBy('product_attachments.sort_order')
            ->orderBy('product_attachments.id')
            ->limit(1);
    }
}
