<?php

namespace App\Notifications;

use App\Models\SupportTicket;
use Illuminate\Notifications\Notification;

final class CustomerSupportUpdate extends Notification
{
    public const string TYPE = 'customer_support_update';

    public function __construct(
        private int $ticketId,
        private string $orderNumber,
        private string $title,
        private string $body,
    ) {}

    public static function sendFor(SupportTicket $ticket, string $title, string $body): void
    {
        $order = $ticket->order;

        CustomerNotifications::dispatch(
            $order->user,
            new self($ticket->id, $order->order_number, $title, $body),
            new CustomerPush($title, 'Open Customer support for details.', route('customer.support.show', ['ticket' => $ticket->id], false)),
        );
    }

    public function via(): array
    {
        return ['database'];
    }

    public function databaseType(): string
    {
        return self::TYPE;
    }

    public function toDatabase(): array
    {
        return [
            'ticketId' => $this->ticketId,
            'orderNumber' => $this->orderNumber,
            'title' => $this->title,
            'body' => $this->body,
        ];
    }
}
