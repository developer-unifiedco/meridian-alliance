<?php

namespace App\Notifications;

use App\Models\Admin;
use App\Support\OrderNumber;
use Illuminate\Notifications\Messages\MailMessage;

final class AdminOrderStatusMail extends QueuedOrderMail
{
    private ?OrderMailDetails $details = null;

    public function __construct(private string $orderNumber, private string $title, ?OrderMailDetails $details = null)
    {
        parent::__construct();
        $this->details = $details;
    }

    public function shouldSend(Admin $admin): bool
    {
        return $admin->is_active;
    }

    public function toMail(): MailMessage
    {
        $number = OrderNumber::current($this->orderNumber);

        $message = (new MailMessage)
            ->subject($this->title.' · '.$number)
            ->line('An update was recorded for order '.$number.'.')
            ->action('View order in admin', route('admin.orders.index', ['search' => $number]))
            ->salutation('Meridian Alliance');

        return $this->withOrderDetails($message, $this->title, $number, $this->details, admin: true);
    }
}
