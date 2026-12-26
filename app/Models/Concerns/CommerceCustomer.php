<?php

namespace App\Models\Concerns;

use App\Models\Cart;
use App\Models\Order;
use App\Models\Transaction;
use App\Models\UserAddress;
use App\Models\Wishlist;
use App\Notifications\PushEndpoint;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use NotificationChannels\WebPush\HasPushSubscriptions;

trait CommerceCustomer
{
    use HasPushSubscriptions;

    public function initializeCommerceCustomer(): void
    {
        if ($this->getFillable() !== []) {
            $this->mergeFillable(['phone']);
        }

        $this->mergeHidden(['google_id', 'google_linked_at', 'two_factor_secret', 'two_factor_recovery_codes']);
        $this->mergeCasts(['google_linked_at' => 'datetime', 'two_factor_confirmed_at' => 'datetime']);
    }

    public function routeNotificationForWebPush(): Collection
    {
        return $this->pushSubscriptions->filter(
            fn ($subscription) => PushEndpoint::canonical($subscription->endpoint) !== null
                && PushEndpoint::validKey($subscription->public_key ?? '', 65)
                && PushEndpoint::validKey($subscription->auth_token ?? '', 16),
        );
    }

    public function sendPasswordResetNotification(#[\SensitiveParameter] $token): void
    {
        if ($this->google_id === null || $this->google_linked_at !== null) {
            parent::sendPasswordResetNotification($token);
        }
    }

    public function addresses(): HasMany
    {
        return $this->hasMany(UserAddress::class);
    }

    public function preferredDeliveryAddress(): ?UserAddress
    {
        $lastUsedAddress = $this->orders()->select('user_address_id')
            ->whereNotNull('user_address_id')
            ->latest('id')
            ->limit(1)
            ->toBase();

        return $this->addresses()->where('id', $lastUsedAddress)->first()
            ?? $this->addresses()->latest('id')->first();
    }

    public function cart(): HasOne
    {
        return $this->hasOne(Cart::class);
    }

    public function wishlists(): HasMany
    {
        return $this->hasMany(Wishlist::class);
    }

    /** @return HasMany<Order, $this> */
    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class);
    }
}
