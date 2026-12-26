<?php

namespace App\Checkout;

use App\Inventory\StockLevels;
use App\Models\CheckoutReservation;
use App\Models\Country;
use App\Models\ProductVariant;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class CheckoutReservations
{
    public const int HOLD_MINUTES = 15;

    public function forCustomer(User $customer, string $token): ?CheckoutReservation
    {
        return CheckoutReservation::query()->where('user_id', $customer->id)->where('token', $token)->first();
    }

    public function reserve(User $customer, string $token, Collection $items, string $countryCode): ?CheckoutReservation
    {
        return DB::transaction(function () use ($customer, $token, $items, $countryCode) {
            User::query()->lockForUpdate()->findOrFail($customer->id);
            if ($existing = $this->forCustomer($customer, $token)) {
                return $existing;
            }

            $warehouse = Country::query()->available()->find($countryCode)?->warehouse;
            if ($warehouse === null || $items->isEmpty()) {
                return null;
            }

            $this->lockVariants($items->pluck('variantId'));
            $active = ProductVariant::query()->whereKey($items->pluck('variantId')->all())
                ->pricedIn($countryCode)->whereHas('product', fn ($query) => $query->listedIn($countryCode))
                ->select('product_variants.id')->selectRaw(StockLevels::AVAILABLE.' AS available_quantity');
            StockLevels::joinAvailability($active, $warehouse);
            $available = $active->pluck('available_quantity', 'product_variants.id');
            if ($items->contains(fn (array $item) => ($available[$item['variantId']] ?? 0) < $item['quantity'])) {
                return null;
            }

            $reservation = CheckoutReservation::query()->create([
                'warehouse_id' => $warehouse->id,
                'user_id' => $customer->id,
                'token' => $token,
                'status' => CheckoutReservation::HELD,
                'expires_at' => now()->addMinutes(self::HOLD_MINUTES),
            ]);
            $reservation->items()->createMany($items->map(fn (array $item) => [
                'product_variant_id' => $item['variantId'],
                'quantity' => $item['quantity'],
            ])->all());

            return $reservation;
        }, attempts: 3);
    }

    /** @return \Illuminate\Database\Eloquent\Collection<int, ProductVariant> */
    public function lockVariants(Collection $ids): \Illuminate\Database\Eloquent\Collection
    {
        return ProductVariant::query()->whereKey($ids->all())->orderBy('id')
            ->lockForUpdate()->get()->keyBy('id');
    }

    public static function activeItems(?int $warehouseId = null, ?int $except = null): Builder
    {
        return DB::table('checkout_reservation_items as items')
            ->join('checkout_reservations as reservations', 'reservations.id', '=', 'items.checkout_reservation_id')
            ->when($warehouseId !== null, fn ($query) => $query->where('reservations.warehouse_id', $warehouseId))
            ->when($except !== null, fn ($query) => $query->where('reservations.id', '!=', $except))
            ->where(fn ($query) => $query
                ->where('reservations.status', CheckoutReservation::PENDING)
                ->orWhere(fn ($held) => $held->where('reservations.status', CheckoutReservation::HELD)
                    ->where('reservations.expires_at', '>', now())));
    }

    public static function reservedQuantity(int $variantId, int $warehouseId, ?int $except = null): int
    {
        return (int) self::activeItems($warehouseId, $except)->where('items.product_variant_id', $variantId)->sum('items.quantity');
    }

    public function release(User $customer, string $token): void
    {
        CheckoutReservation::query()->where('user_id', $customer->id)->where('token', $token)
            ->where('status', CheckoutReservation::HELD)
            ->update(['status' => CheckoutReservation::RELEASED]);
    }

    public function expireUnpaid(): int
    {
        return CheckoutReservation::query()->where('status', CheckoutReservation::HELD)
            ->where('expires_at', '<=', now())->update(['status' => CheckoutReservation::EXPIRED]);
    }

    public function assertCanDelete(ProductVariant $variant): void
    {
        if (self::activeItems()->where('items.product_variant_id', $variant->id)->exists()) {
            throw ValidationException::withMessages(['quantity' => 'Stock is reserved for a checkout. Try again once the reservation is resolved.']);
        }
    }
}
