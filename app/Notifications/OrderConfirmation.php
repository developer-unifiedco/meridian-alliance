<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;

final class OrderConfirmation extends QueuedOrderMail
{
    private ?OrderMailDetails $details = null;

    public function __construct(
        private string $number,
        private string $currency,
        private string $total,
        private bool $cashOnDelivery,
        ?OrderMailDetails $details = null,
    ) {
        parent::__construct();
        $this->details = $details;
    }

    public function toMail(): MailMessage
    {
        $message = (new MailMessage)
            ->subject('Order '.$this->number.' confirmed')
            ->line('We’re preparing your items for dispatch. You’ll receive another update when your order ships.')
            ->action('View your order', route('customer.orders.show', ['orderNumber' => $this->number]))
            ->salutation('Meridian Alliance');

        if ($this->details === null) {
            return $message->line(($this->cashOnDelivery ? 'Due on delivery ' : 'Order total ').$this->currency.' '.$this->total.'.');
        }

        return $this->withOrderDetails($message, 'Order confirmed', $this->number, $this->details);
    }
}
