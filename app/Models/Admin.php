<?php

namespace App\Models;

use App\Notifications\AdminPasswordReset;
use App\Notifications\PushEndpoint;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use NotificationChannels\WebPush\HasPushSubscriptions;
use NotificationChannels\WebPush\PushSubscription;

#[Fillable(['name', 'email', 'password', 'is_active'])]
#[Hidden(['password', 'remember_token', 'avatar_path'])]
class Admin extends Authenticatable
{
    use HasPushSubscriptions, Notifiable;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'is_active' => 'boolean',
            'preferred_warehouse_id' => 'integer',
        ];
    }

    public function sendPasswordResetNotification(#[\SensitiveParameter] $token): void
    {
        $this->notify(new AdminPasswordReset($token));
    }

    public function avatarUrl(): ?string
    {
        return $this->avatar_path
            ? route('admin.profile.avatar.show', ['v' => basename($this->avatar_path)], absolute: false)
            : null;
    }

    /**
     * @return Collection<int, PushSubscription>
     */
    public function routeNotificationForWebPush(): Collection
    {
        return $this->is_active ? $this->pushSubscriptions->filter(
            fn (PushSubscription $subscription) => PushEndpoint::canonical($subscription->endpoint) !== null
                && PushEndpoint::validKey($subscription->public_key ?? '', 65)
                && PushEndpoint::validKey($subscription->auth_token ?? '', 16),
        ) : new Collection;
    }
}
