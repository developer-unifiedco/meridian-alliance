<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\User;
use App\Notifications\PushEndpoint;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\ValidationException;
use Minishlink\WebPush\ContentEncoding;
use NotificationChannels\WebPush\PushSubscription;

abstract class PushSubscriptionController extends Controller
{
    public function store(Request $request): Response
    {
        $subscriber = $this->subscriber($request);
        $subscription = $request->validate([
            'endpoint' => $this->endpointRules(),
            'keys.auth' => $this->keyRules(22, 16),
            'keys.p256dh' => $this->keyRules(87, 65),
        ]);
        $endpoint = PushEndpoint::canonical($subscription['endpoint']);
        if ($endpoint === null) {
            throw ValidationException::withMessages(['endpoint' => 'Use a subscription from a supported browser push service.']);
        }

        $model = new PushSubscription;
        $model->getConnection()->transaction(function () use ($model, $subscriber, $subscription, $endpoint): void {
            $keys = [
                'public_key' => $subscription['keys']['p256dh'],
                'auth_token' => $subscription['keys']['auth'],
                'content_encoding' => ContentEncoding::aes128gcm->value,
            ];
            $now = $model->freshTimestamp();
            $model->newQuery()->toBase()->insertOrIgnore([
                ...$keys,
                'endpoint' => $endpoint,
                'subscribable_type' => $subscriber->getMorphClass(),
                'subscribable_id' => $subscriber->getKey(),
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $saved = $model->newQuery()->lockForUpdate()->where('endpoint', $endpoint)->firstOrFail();
            abort_unless($subscriber->ownsPushSubscription($saved), 409);
            $saved->update($keys);
        });

        return response()->noContent();
    }

    public function status(Request $request): JsonResponse
    {
        $subscriber = $this->subscriber($request);
        $subscription = PushSubscription::findByEndpoint($this->requestedEndpoint($request));

        return response()->json(['state' => match (true) {
            $subscription === null => 'off',
            ! $subscriber->ownsPushSubscription($subscription) => 'conflict',
            PushEndpoint::validKey($subscription->public_key ?? '', 65)
                && PushEndpoint::validKey($subscription->auth_token ?? '', 16) => 'enabled',
            default => 'off',
        }])->header('Cache-Control', 'no-store');
    }

    public function destroy(Request $request): Response
    {
        $subscriber = $this->subscriber($request);
        $endpoint = $this->requestedEndpoint($request);
        $model = new PushSubscription;
        $model->getConnection()->transaction(function () use ($model, $subscriber, $endpoint): void {
            $subscription = $model->newQuery()->lockForUpdate()->where('endpoint', $endpoint)->first();
            if ($subscription !== null) {
                abort_unless($subscriber->ownsPushSubscription($subscription), 409);
                $subscription->delete();
            }
        });

        return response()->noContent();
    }

    abstract protected function subscriber(Request $request): Admin|User;

    private function requestedEndpoint(Request $request): string
    {
        $endpoint = $request->validate(['endpoint' => $this->endpointRules()])['endpoint'];

        return PushEndpoint::canonical($endpoint) ?? $endpoint;
    }

    /** @return list<string> */
    private function endpointRules(): array
    {
        return ['required', 'string', 'url:https', 'max:'.PushSubscription::ENDPOINT_MAX_LENGTH];
    }

    /** @return list<string|Closure> */
    private function keyRules(int $encodedLength, int $byteLength): array
    {
        return ['bail', 'required', 'string', 'size:'.$encodedLength, function (string $attribute, string $value, Closure $fail) use ($byteLength): void {
            if (! PushEndpoint::validKey($value, $byteLength)) {
                $fail('The browser supplied an invalid notification key.');
            }
        }];
    }
}
