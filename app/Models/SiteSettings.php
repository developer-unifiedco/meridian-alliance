<?php

namespace App\Models;

use App\Support\DeliveryCountries;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;

/**
 * @property string $delivery_fee
 * @property string|null $free_delivery_threshold
 */
#[Fillable([
    'delivery_fee', 'free_delivery_threshold', 'delivery_coverage',
    'delivery_min_days', 'delivery_max_days',
    'tax_enabled', 'tax_name', 'tax_purpose', 'tax_rate',
])]
class SiteSettings extends Model
{
    public const string WORLDWIDE = 'worldwide';

    public const string QATAR = 'qatar';

    public const array DELIVERY_MODES = [self::WORLDWIDE, self::QATAR];

    protected $table = 'site_settings';

    protected function casts(): array
    {
        return [
            'delivery_fee' => 'decimal:2',
            'free_delivery_threshold' => 'decimal:2',
            'delivery_min_days' => 'integer',
            'delivery_max_days' => 'integer',
            'tax_enabled' => 'boolean',
            'tax_rate' => 'decimal:2',
        ];
    }

    protected function deliveryCoverage(): Attribute
    {
        // Legacy selected-area settings fall back to Qatar coverage.
        return Attribute::get(fn (?string $value): string => $value === self::WORLDWIDE ? self::WORLDWIDE : self::QATAR);
    }

    public function deliveryAmount(int $subtotal): int
    {
        if ($this->free_delivery_threshold !== null
            && $subtotal >= (int) round((float) $this->free_delivery_threshold * 1000)) {
            return 0;
        }

        return (int) round((float) $this->delivery_fee * 1000);
    }

    /** @return array{name: string, purpose: string, rate: string, amount: int}|null */
    public function taxForSubtotal(int $subtotal): ?array
    {
        if (! config('commerce.vat_registration_confirmed') || ! $this->tax_enabled) {
            return null;
        }

        $basisPoints = (int) round((float) $this->tax_rate * 100);
        // Round once on the order subtotal to dirhams and return the result in checkout's thousandths.
        $amount = intdiv($subtotal * $basisPoints + 50_000, 100_000) * 10;

        return [
            'name' => $this->tax_name,
            'purpose' => $this->tax_purpose,
            'rate' => $this->tax_rate,
            'amount' => $amount,
        ];
    }

    /** @return list<array{value: string, label: string}> */
    public function deliveryCountries(): array
    {
        return DeliveryCountries::options($this->delivery_coverage === self::QATAR ? [DeliveryCountries::QATAR] : null);
    }

    public function deliveryIssue(string $country): ?string
    {
        return $this->delivery_coverage === self::QATAR && $country !== DeliveryCountries::QATAR
            ? 'Delivery is available in Qatar only.'
            : null;
    }
}
