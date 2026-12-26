<?php

namespace App\Http\Controllers\Admin;

use App\Actions\AdminNavigationCounts;
use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Notifications\NewSupportTicket;
use App\Notifications\SupportTicketReply;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Notifications\DatabaseNotification;
use Inertia\Inertia;
use Inertia\Response;

class NotificationController extends Controller
{
    private const array FILTERS = ['all', 'unread', 'support'];

    public function index(Request $request): Response|JsonResponse
    {
        $admin = $this->activeAdmin($request);
        $filter = $this->filter($request);

        if ($request->expectsJson()) {
            return response()->json([
                'notifications' => $admin->notifications()->orderByDesc('id')->limit(5)->get()
                    ->map($this->notificationData(...)),
            ])->header('Cache-Control', 'no-store');
        }

        return Inertia::render('admin/notifications', [
            'filter' => $filter,
            'notifications' => fn () => ($filter === 'unread' ? $admin->unreadNotifications() : $admin->notifications())
                ->when($filter === 'support', fn ($query) => $query->whereIn('type', [NewSupportTicket::TYPE, SupportTicketReply::TYPE]))
                ->orderByDesc('id')
                ->paginate(20)
                ->withQueryString()
                ->through($this->notificationData(...)),
        ]);
    }

    public function counts(Request $request): JsonResponse
    {
        return response()->json(AdminNavigationCounts::forAdmin($this->activeAdmin($request)))
            ->header('Cache-Control', 'no-store');
    }

    public function open(Request $request, string $notification): RedirectResponse
    {
        $item = $this->activeAdmin($request)->notifications()->findOrFail($notification);
        $item->markAsRead();
        $url = $item->data['url'] ?? null;

        return is_string($url) && str_starts_with($url, '/admin/') && ! str_contains($url, '\\')
            ? redirect()->to($url, 303)
            : to_route('admin.notifications.index', status: 303);
    }

    public function readAll(Request $request): RedirectResponse|HttpResponse
    {
        $this->activeAdmin($request)->unreadNotifications()->update(['read_at' => now()]);
        if ($request->expectsJson()) {
            return response()->noContent();
        }
        $filter = $this->filter($request);
        $query = $filter === 'all' ? [] : ['filter' => $filter];

        return to_route('admin.notifications.index', $query, 303);
    }

    private function filter(Request $request): string
    {
        $filter = $request->input('filter');

        return in_array($filter, self::FILTERS, true) ? $filter : 'all';
    }

    private function notificationData(DatabaseNotification $notification): array
    {
        return [
            'id' => $notification->getKey(),
            'type' => $notification->type,
            'title' => $notification->data['title'],
            'body' => $notification->data['body'],
            'unread' => $notification->unread(),
            'createdAt' => $notification->created_at?->toIso8601String(),
        ];
    }

    private function activeAdmin(Request $request): Admin
    {
        $admin = $request->user('admin');
        abort_unless($admin instanceof Admin && $admin->is_active, 403);

        return $admin;
    }
}
