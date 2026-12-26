<?php

namespace App\Notifications;

final class SupportTicketReply extends AdminAlert
{
    public const string TYPE = 'support_ticket_reply';

    public function __construct(private int $ticketId) {}

    public function databaseType(): string
    {
        return self::TYPE;
    }

    public function toDatabase(): array
    {
        return [
            'title' => 'New reply on support ticket #'.$this->ticketId,
            'body' => 'A customer has replied. Open the ticket to read the message.',
            'url' => route('admin.support.show', ['ticket' => $this->ticketId], absolute: false),
        ];
    }
}
