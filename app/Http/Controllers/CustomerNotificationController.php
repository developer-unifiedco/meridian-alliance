<?php

namespace App\Http\Controllers;

use App\Notifications\CustomerNotifications;
use App\Notifications\CustomerOrderUpdate;
use App\Notifications\CustomerPush;
use App\Notifications\CustomerSupportUpdate;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;
use Inertia\Inertia;
use Inertia\Response;

class CustomerNotificationController extends Controller
{
    private const array FILTERS = ['all', 'unread', 'support', 'orders'];

    public function index(Request $request): Response
    {
        $legacy = $this->isOrderUpdates($request);
        $filter = $this->filter($request);
        $updates = $this->updates($request);

        return Inertia::render('customer-account/notifications', [
            'filter' => $filter,
            'legacy' => $legacy,
            'pushPublicKey' => CustomerPush::publicKey(),
            'unread' => fn () => (clone $updates)->whereNull('read_at')->count(),
            'updates' => fn () => (clone $updates)
                ->when($filter === 'unread', fn ($query) => $query->whereNull('read_at'))
                ->when($filter === 'support', fn ($query) => $query->where('type', CustomerSupportUpdate::TYPE))
                ->when($filter === 'orders', fn ($query) => $query->where('type', CustomerOrderUpdate::TYPE))
                ->orderByDesc('id')->simplePaginate(15)->withQueryString()
                ->through(fn (DatabaseNotification $update) => [
                    'id' => $update->id,
                    'type' => $update->type,
                    'orderNumber' => $update->data['orderNumber'],
                    'ticketId' => $update->data['ticketId'] ?? null,
                    'title' => $update->data['title'],
                    'body' => $update->data['body'],
                    'unread' => $update->unread(),
                    'createdAt' => $update->created_at?->toISOString(),
                ]),
        ]);
    }

    public function open(Request $request, string $update): RedirectResponse
    {
        $notification = $this->updates($request)->findOrFail($update);
        $notification->markAsRead();

        return $notification->type === CustomerSupportUpdate::TYPE
            ? to_route('customer.support.show', ['ticket' => $notification->data['ticketId']], 303)
            : to_route('customer.orders.show', ['orderNumber' => $notification->data['orderNumber']], 303);
    }

    public function readAll(Request $request): RedirectResponse
    {
        $this->updates($request)->whereNull('read_at')->update(['read_at' => now()]);
        $filter = $this->filter($request);

        return to_route($this->isOrderUpdates($request) ? 'customer.order-updates.index' : 'customer.notifications.index',
            $filter === 'all' ? [] : ['filter' => $filter], 303);
    }

    private function updates(Request $request): MorphMany
    {
        return $request->user('web')->notifications()->whereIn('type',
            $this->isOrderUpdates($request) ? [CustomerOrderUpdate::TYPE] : CustomerNotifications::TYPES);
    }

    private function filter(Request $request): string
    {
        $filter = $request->input('filter');

        return ! $this->isOrderUpdates($request) && in_array($filter, self::FILTERS, true) ? $filter : 'all';
    }

    private function isOrderUpdates(Request $request): bool
    {
        return $request->routeIs('customer.order-updates.*');
    }
}
