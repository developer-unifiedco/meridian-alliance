<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Models\Order;
use App\Models\SupportMessage;
use App\Models\SupportTicket;
use App\Models\User;
use App\Notifications\AdminNotifications;
use App\Notifications\CustomerSupportUpdate;
use App\Notifications\NewSupportTicket;
use App\Notifications\SupportTicketReply;
use App\Support\OrderNumber;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use LogicException;

class SupportController extends Controller
{
    private const int MESSAGE_PAGE_SIZE = 40;

    public function index(Request $request): Response
    {
        return $this->workspace($request, $this->actor($request));
    }

    public function show(Request $request, int $ticket): Response
    {
        $actor = $this->actor($request);
        $current = $this->ticketsFor($actor)->with('order.user:id,name')->findOrFail($ticket);

        return $this->workspace($request, $actor, $current);
    }

    public function create(Request $request): Response
    {
        $customer = $request->user('web');
        $orderNumber = $request->query('order');
        $order = is_string($orderNumber) ? $this->findOrder($customer, $orderNumber) : null;
        abort_if($orderNumber !== null && $order === null, 404);

        return Inertia::render('customer-support/create', [
            'selectedOrder' => $order?->order_number,
            'orders' => $customer->orders()->latest('id')
                ->get(['order_number', 'created_at', 'total_amount', 'currency_code'])
                ->map(fn (Order $item) => [
                    'number' => $item->order_number,
                    'createdAt' => $item->created_at?->toISOString(),
                    'total' => $item->total_amount,
                    'currency' => $item->currency_code,
                ]),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $fields = $request->validate([
            'order_number' => ['required', 'string', 'max:80'],
            'subject' => ['required', 'string', 'max:120'],
            'message' => ['required', 'string', 'max:3000'],
        ], [
            'order_number.required' => 'Choose an order.',
            'subject.required' => 'Enter a subject.',
            'message.required' => 'Tell us what happened.',
        ]);
        $order = $this->findOrder($request->user('web'), $fields['order_number']);
        if (! $order) {
            throw ValidationException::withMessages(['order_number' => 'Choose an order from your account.']);
        }

        $ticket = DB::transaction(function () use ($order, $fields): SupportTicket {
            $ticket = SupportTicket::create([
                'order_id' => $order->id,
                'subject' => $fields['subject'],
                'status' => SupportTicket::PENDING,
            ]);
            $ticket->messages()->create(['body' => $fields['message']]);
            AdminNotifications::dispatch(new NewSupportTicket($ticket->id, $order->order_number));

            return $ticket;
        }, attempts: 3);

        Inertia::flash('supportTicketCreated', true);

        return to_route('customer.support.show', ['ticket' => $ticket->id], 303);
    }

    public function reply(Request $request, int $ticket): RedirectResponse
    {
        $actor = $this->actor($request);
        $message = $request->validate(['message' => ['required', 'string', 'max:3000']])['message'];

        DB::transaction(function () use ($actor, $ticket, $message): void {
            $current = $this->ticketsFor($actor)->lockForUpdate()->findOrFail($ticket);
            if ($current->status !== SupportTicket::OPEN) {
                throw ValidationException::withMessages(['message' => 'Messages can only be sent while the ticket is open.']);
            }

            $current->messages()->create([
                'body' => $message,
                'from_admin' => $actor instanceof Admin,
                'admin_id' => $actor instanceof Admin ? $actor->id : null,
            ]);
            $current->touch();
            if ($actor instanceof Admin) {
                CustomerSupportUpdate::sendFor($current, 'New reply from support', 'The support team replied to your ticket.');
            } else {
                AdminNotifications::dispatch(new SupportTicketReply($current->id));
            }
        }, attempts: 3);

        return back(303);
    }

    public function accept(Request $request, int $ticket): RedirectResponse
    {
        return $this->transition($request, $ticket, SupportTicket::PENDING, SupportTicket::OPEN);
    }

    public function resolve(Request $request, int $ticket): RedirectResponse
    {
        return $this->transition($request, $ticket, SupportTicket::OPEN, SupportTicket::RESOLVED);
    }

    public function messages(Request $request, int $ticket): JsonResponse
    {
        $fields = $request->validate(['before' => ['required', 'integer', 'min:1']]);
        $current = $this->ticketsFor($this->actor($request))->findOrFail($ticket);

        return response()->json($this->messagePage($current, (int) $fields['before']))
            ->header('Cache-Control', 'private, no-store');
    }

    private function transition(Request $request, int $ticket, string $from, string $to): RedirectResponse
    {
        $admin = $this->actor($request);
        abort_unless($admin instanceof Admin, 403);

        DB::transaction(function () use ($admin, $ticket, $from, $to): void {
            $current = SupportTicket::query()->lockForUpdate()->findOrFail($ticket);
            if ($current->status === $to) {
                return;
            }
            if ($current->status !== $from) {
                throw ValidationException::withMessages(['status' => 'This ticket has already changed status.']);
            }

            $audit = match ($to) {
                SupportTicket::OPEN => ['accepted_by_admin_id' => $admin->id, 'accepted_at' => now()],
                SupportTicket::RESOLVED => ['resolved_by_admin_id' => $admin->id, 'resolved_at' => now()],
                default => throw new LogicException('Invalid ticket transition.'),
            };
            $current->update(['status' => $to, ...$audit]);
            if ($to === SupportTicket::OPEN) {
                CustomerSupportUpdate::sendFor($current, 'Support ticket accepted', 'Your ticket is open. You can now reply to the support team.');
            } else {
                CustomerSupportUpdate::sendFor($current, 'Support ticket resolved', 'Your conversation is closed and available to read.');
            }
        }, attempts: 3);

        return back(303);
    }

    private function workspace(Request $request, Admin|User $actor, ?SupportTicket $ticket = null): Response
    {
        $admin = $actor instanceof Admin;
        $status = $request->query('status');
        $status = in_array($status, SupportTicket::STATUSES, true) ? $status : null;
        $search = mb_substr(trim($request->string('search')->toString()), 0, 120);

        return Inertia::render($admin ? 'admin/support' : 'customer-support/index', [
            ...($admin ? [] : ['hasTickets' => fn () => $this->ticketsFor($actor)->exists()]),
            'filters' => ['status' => $status, 'search' => $search],
            'tickets' => fn () => $this->ticketsFor($actor)->with('order.user:id,name', 'latestMessage')
                ->when($status !== null, fn (Builder $query) => $query->where('status', $status))
                ->when($search !== '', fn (Builder $query) => $query->where(function (Builder $matches) use ($search): void {
                    $matches->whereLike('subject', '%'.$search.'%')
                        ->orWhereHas('order', fn (Builder $orders) => $orders->whereLike('order_number', '%'.OrderNumber::current($search).'%'));
                }))
                ->latest('updated_at')->orderByDesc('id')
                ->simplePaginate(20)->withQueryString()
                ->through(fn (SupportTicket $item) => [
                    ...$this->ticketData($item, $admin),
                    'preview' => Str::limit(Str::squish($item->latestMessage?->body ?? ''), 120),
                ]),
            'ticket' => fn () => $ticket ? [
                ...$this->ticketData($ticket, $admin),
                'acceptedAt' => $ticket->accepted_at?->toISOString(),
                'resolvedAt' => $ticket->resolved_at?->toISOString(),
                'thread' => $this->messagePage($ticket),
            ] : null,
        ]);
    }

    private function ticketData(SupportTicket $ticket, bool $admin): array
    {
        return [
            'id' => $ticket->id,
            'subject' => $ticket->subject,
            'status' => $ticket->status,
            'orderNumber' => $ticket->order->order_number,
            'customer' => $admin ? $ticket->order->user?->name : null,
            'updatedAt' => $ticket->updated_at?->toISOString(),
        ];
    }

    private function messagePage(SupportTicket $ticket, ?int $before = null): array
    {
        $messages = $ticket->messages()->latest('id')->when($before !== null, fn ($query) => $query->where('id', '<', $before))
            ->limit(self::MESSAGE_PAGE_SIZE + 1)->get();
        $page = $messages->take(self::MESSAGE_PAGE_SIZE);
        $next = $messages->count() > self::MESSAGE_PAGE_SIZE ? $page->last()->id : null;

        return [
            'messages' => $page->reverse()->values()->map(fn (SupportMessage $message) => [
                'id' => $message->id,
                'body' => $message->body,
                'fromAdmin' => $message->from_admin,
                'sentAt' => $message->created_at?->toISOString(),
            ]),
            'before' => $next,
        ];
    }

    /** @return Builder<SupportTicket> */
    private function ticketsFor(Admin|User $actor): Builder
    {
        return SupportTicket::query()->when($actor instanceof User,
            fn (Builder $tickets) => $tickets->whereHas('order', fn (Builder $orders) => $orders->where('user_id', $actor->id)));
    }

    private function actor(Request $request): Admin|User
    {
        if ($request->routeIs('admin.support.*')) {
            $admin = $request->user('admin');
            abort_unless($admin instanceof Admin && $admin->is_active, 403);

            return $admin;
        }

        return $request->user('web');
    }

    private function findOrder(User $customer, string $number): ?Order
    {
        $current = OrderNumber::current($number);

        return $customer->orders()
            ->where(fn (Builder $orders) => $orders->where('order_number', $current)->orWhere('previous_order_number', $number))
            ->orderByRaw('case when order_number = ? then 0 else 1 end', [$current])
            ->first();
    }
}
