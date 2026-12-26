<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;

final class CustomerOrderStatusMail extends QueuedOrderMail
{
    public function __construct(private CustomerOrderUpdate $update)
    {
        parent::__construct();
    }

    public function toMail(): MailMessage
    {
        $message = (new MailMessage)
            ->subject($this->update->title.' · '.$this->update->orderNumber)
            ->line($this->update->body)
            ->action('View your order', route('customer.orders.show', ['orderNumber' => $this->update->orderNumber]))
            ->salutation('Meridian Alliance');

        return $this->withOrderDetails($message, $this->update->title, $this->update->orderNumber, $this->update->details);
    }
}
