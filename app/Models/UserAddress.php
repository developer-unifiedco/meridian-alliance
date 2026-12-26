<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'user_id',
    'pincode',
    'country_code',
    'delivery_area_key',
    'city',
    'state',
    'zone_number',
    'street_number',
    'building_number',
    'unit',
    'flat',
    'house_number',
    'apartment',
    'area',
    'sector_or_village',
    'address_type',
    'address_line',
    'landmark',
    'recipient_name',
    'phone',
])]
class UserAddress extends Model
{
    public const array DELIVERY_FIELDS = ['city', 'zone_number', 'street_number', 'building_number', 'unit', 'landmark'];

    public const array DISPLAY_FIELDS = [
        ...self::DELIVERY_FIELDS,
        'country_code', 'address_line', 'flat', 'house_number', 'apartment', 'area',
        'sector_or_village', 'state', 'pincode', 'recipient_name', 'phone',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'address_type' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return HasMany<Order, $this>
     */
    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }
}
