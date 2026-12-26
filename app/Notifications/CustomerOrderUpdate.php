<?php

namespace App\Notifications;

use App\Models\Order;
use App\Models\OrderReturn;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\DB;
use Throwable;

final class CustomerOrderUpdate extends Notification
{
    public const string TYPE = 'customer_order_update';

    public readonly string $orderNumber;

    public ?OrderMailDetails $details = null;

    public function __construct(
        Order|string $order,
        public readonly string $title,
        public readonly string $body,
        ?OrderReturn $return = null,
        ?Transaction $refund = null,
    ) {
        $this->orderNumber = $order instanceof Order ? $order->order_number : $order;
        if ($order instanceof Order) {
            $this->details = new OrderMailDetails($order, $return, $refund);
        }
    }

    public function dispatch(User $customer, bool $push = false): void
    {
        if ($push) {
            CustomerNotifications::dispatch($customer, $this, new CustomerOrderPush($this->orderNumber, $this->title));
        } else {
            $customer->notifyNow($this);
        }

        $this->queueMail($customer);
    }

    public function queueMail(User $customer, ?OrderConfirmation $confirmation = null): void
    {
        DB::afterCommit(function () use ($customer, $confirmation): void {
            try {
                $customer->notify($confirmation ?? new CustomerOrderStatusMail($this));
            } catch (Throwable $exception) {
                report($exception);
            }

            AdminNotifications::mailOrderUpdate($this);
        });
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
            'orderNumber' => $this->orderNumber,
            'title' => $this->title,
            'body' => $this->body,
        ];
    }
}
