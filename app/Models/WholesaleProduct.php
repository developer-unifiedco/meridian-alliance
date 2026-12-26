<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'name', 'name_ar', 'brand', 'brand_ar', 'category', 'category_ar',
    'description', 'description_ar', 'image', 'image_mode', 'is_active', 'food_information',
])]
class WholesaleProduct extends Model
{
    public const int LEGACY_IMAGE_ID = 0;

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'food_information' => 'array',
        ];
    }

    /** @return HasMany<WholesaleVariant, $this> */
    public function variants(): HasMany
    {
        return $this->hasMany(WholesaleVariant::class)->orderBy('id');
    }

    /** @return HasMany<WholesaleProductAttachment, $this> */
    public function attachments(): HasMany
    {
        return $this->hasMany(WholesaleProductAttachment::class)->orderBy('id');
    }

    /** @return list<string> */
    public function galleryPaths(int $variantId): array
    {
        if ($this->image_mode === 'variant') {
            $paths = $this->attachments->where('wholesale_variant_id', $variantId)->pluck('path')->values()->all();
            if ($paths !== []) {
                return $paths;
            }
        }

        return [
            ...($this->image ? [$this->image] : []),
            ...$this->attachments->whereNull('wholesale_variant_id')->pluck('path')->all(),
        ];
    }
}
