<?php

namespace App\Models;

use App\Constants\OrderStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property array<string, mixed> $shipping_address
 * @property string $order_number
 * @property string $subtotal
 * @property string $shipping_amount
 * @property string|null $free_delivery_threshold
 * @property string $total_amount
 * @property Carbon|null $confirmed_at
 * @property Carbon|null $shipped_at
 * @property Carbon|null $out_for_delivery_at
 * @property Carbon|null $delivered_at
 * @property Carbon|null $delivery_failed_at
 * @property Carbon|null $cancelled_at
 * @property Carbon|null $invoice_generated_at
 * @property Carbon|null $invoice_failed_at
 */
#[Fillable([
    'warehouse_id',
    'currency_code',
    'order_number',
    'checkout_token',
    'user_id',
    'user_address_id',
    'shipping_address',
    'status',
    'payment_status',
    'payment_method',
    'legacy_payment_method',
    'payment_reference',
    'payment_proof_path',
    'subtotal',
    'discount_code',
    'discount_amount',
    'shipping_amount',
    'tax_name',
    'tax_purpose',
    'tax_rate',
    'tax_amount',
    'delivery_min_days',
    'delivery_max_days',
    'free_delivery_threshold',
    'total_amount',
    'notes',
    'shipping_carrier',
    'tracking_number',
    'tracking_url',
    'confirmed_at',
    'shipped_at',
    'out_for_delivery_at',
    'delivered_at',
    'delivery_failure_reason',
    'delivery_failed_at',
    'delivery_failed_by_admin_id',
    'cancellation_reason',
    'cancelled_at',
    'cancelled_by_admin_id',
    'cancelled_by_customer',
])]
#[Hidden(['payment_proof_path', 'checkout_token', 'previous_order_number'])]
class Order extends Model
{
    public const array TAX_COLUMNS = ['tax_name', 'tax_purpose', 'tax_rate', 'tax_amount'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'shipping_address' => 'array',
            'status' => 'integer',
            'payment_status' => 'integer',
            'payment_method' => 'integer',
            'subtotal' => 'decimal:3',
            'discount_amount' => 'decimal:3',
            'shipping_amount' => 'decimal:3',
            'tax_rate' => 'decimal:2',
            'tax_amount' => 'decimal:3',
            'delivery_min_days' => 'integer',
            'delivery_max_days' => 'integer',
            'free_delivery_threshold' => 'decimal:2',
            'total_amount' => 'decimal:3',
            'confirmed_at' => 'datetime',
            'shipped_at' => 'datetime',
            'out_for_delivery_at' => 'datetime',
            'delivered_at' => 'datetime',
            'delivery_failed_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'cancelled_by_customer' => 'boolean',
            'invoice_generated_at' => 'datetime',
            'invoice_failed_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Warehouse, $this> */
    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function customerStatusLabel(): string
    {
        return $this->status === OrderStatus::SHIPPED && $this->out_for_delivery_at !== null
            ? 'Out for delivery'
            : OrderStatus::label($this->status);
    }

    public function hasBeenConfirmed(): bool
    {
        return $this->confirmed_at !== null
            || in_array($this->status, [
                ...OrderStatus::PENDING_SHIPMENT_STATUSES,
                OrderStatus::SHIPPED,
                OrderStatus::DELIVERED,
                OrderStatus::DELIVERY_FAILED,
            ], true);
    }

    public function deliveryTimeZone(): string
    {
        return $this->warehouse?->timezone ?? config('app.timezone');
    }

    /** @return list<string> */
    public function deliveryAddressLines(): array
    {
        $address = $this->shipping_address ?? [];
        $numbered = filled($address['zone_number'] ?? null)
            || filled($address['street_number'] ?? null)
            || filled($address['building_number'] ?? null);
        $street = $numbered ? [
            filled($address['zone_number'] ?? null) ? 'Zone '.$address['zone_number'] : null,
            filled($address['street_number'] ?? null) ? 'Street '.$address['street_number'] : null,
            filled($address['building_number'] ?? null) ? 'Building '.$address['building_number'] : null,
        ] : [
            $address['address_line'] ?? null, $address['flat'] ?? null,
            $address['house_number'] ?? null, $address['apartment'] ?? null,
        ];
        if (filled($address['unit'] ?? null)) {
            $street[] = 'Unit '.$address['unit'];
        }
        $locality = array_map(fn (string $field) => $address[$field] ?? null, [
            'area', 'sector_or_village', 'city', 'state', 'pincode', 'country_name',
        ]);

        return array_values(array_filter([
            $address['recipient_name'] ?? null,
            implode(', ', array_filter($street, filled(...))),
            implode(', ', array_filter($locality, filled(...))),
        ], filled(...)));
    }

    /** @return array{name: string, purpose: string, rate: string, amount: string}|null */
    public function taxDetails(): ?array
    {
        return $this->tax_name === null ? null : [
            'name' => $this->tax_name,
            'purpose' => $this->tax_purpose,
            'rate' => $this->tax_rate,
            'amount' => $this->tax_amount,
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
     * @return BelongsTo<UserAddress, $this>
     */
    public function address(): BelongsTo
    {
        return $this->belongsTo(UserAddress::class, 'user_address_id');
    }

    /**
     * @return HasMany<OrderProduct, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(OrderProduct::class);
    }

    /**
     * @return HasMany<Transaction, $this>
     */
    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class);
    }

    /** @return HasMany<OrderReturn, $this> */
    public function returns(): HasMany
    {
        return $this->hasMany(OrderReturn::class)->orderByDesc('id');
    }
}
