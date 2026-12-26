<?php

namespace App\Support;

use App\Models\Admin;
use App\Models\Country;
use App\Models\Warehouse;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

final class AdminWarehouse
{
    /** @param Collection<int, Warehouse> $options */
    private function __construct(public readonly ?Warehouse $current, private readonly Collection $options) {}

    public static function fromRequest(Request $request): self
    {
        $selection = $request->attributes->get(self::class);
        if ($selection instanceof self) {
            return $selection;
        }

        $admin = $request->user('admin');
        $warehouses = Warehouse::query()->orderBy('name')->orderBy('id')->get();
        $current = $warehouses->find($admin instanceof Admin ? $admin->preferred_warehouse_id : null)
            ?? $warehouses->firstWhere('country_code', config('commerce.default_shopping_country'))
            ?? $warehouses->first();

        $selection = new self($current, $warehouses);
        $request->attributes->set(self::class, $selection);

        return $selection;
    }

    public function market(?Country $expected = null): Country
    {
        $country = $this->current?->country;
        abort_unless($country, 404);

        if ($expected !== null && ! $country->is($expected)) {
            throw ValidationException::withMessages([
                'warehouse' => 'The selected warehouse changed. Reload this page before saving.',
            ]);
        }

        return $country;
    }

    /** @return array{value: string, options: list<array{value: string, label: string}>} */
    public function toArray(): array
    {
        return [
            'value' => (string) $this->current?->id,
            'options' => array_values($this->options->map(fn (Warehouse $warehouse) => [
                'value' => (string) $warehouse->id,
                'label' => $warehouse->name,
            ])->all()),
        ];
    }
}
