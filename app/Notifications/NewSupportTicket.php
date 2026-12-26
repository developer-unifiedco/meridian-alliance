<?php

namespace App\Notifications;

final class NewSupportTicket extends AdminAlert
{
    public const string TYPE = 'support_ticket_opened';

    public function __construct(private int $ticketId, private string $orderNumber) {}

    public function databaseType(): string
    {
        return self::TYPE;
    }

    public function toDatabase(): array
    {
        return [
            'title' => 'New support ticket #'.$this->ticketId,
            'body' => 'Order '.$this->orderNumber.' is awaiting support.',
            'url' => route('admin.support.show', ['ticket' => $this->ticketId], absolute: false),
        ];
    }
}
