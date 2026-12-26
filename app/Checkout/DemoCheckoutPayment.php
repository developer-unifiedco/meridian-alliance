<?php

namespace App\Checkout;

use App\Constants\OrderStatus;
use App\Constants\PaymentGateway;
use App\Constants\PaymentMethod;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Models\CheckoutReservation;
use App\Models\Order;
use App\Models\User;
use App\Notifications\CustomerOrderUpdate;
use Illuminate\Support\Facades\DB;
use Throwable;

final class DemoCheckoutPayment
{
    private const int OTP_MINUTES = 15;

    public function __construct(
        private CheckoutOrders $orders,
    ) {}

    /** Call with the reservation locked inside the current transaction. */
    public function start(CheckoutReservation $reservation, User $customer, array $address, array $summary): Order
    {
        $order = $this->orders->create($reservation, $customer, $address, $summary, PaymentMethod::TEST_CARD, PaymentGateway::DEMO, 'TEST');

        $reservation->update([
            'status' => CheckoutReservation::PENDING,
            'payment_due_at' => now()->addMinutes(self::OTP_MINUTES),
        ]);

        return $order;
    }

    public function settle(int $reservationId): void
    {
        DB::transaction(function () use ($reservationId): void {
            $reservation = CheckoutReservation::query()->lockForUpdate()->find($reservationId);
            if (! $reservation || $reservation->status !== CheckoutReservation::PENDING
                || ! $reservation->payment_due_at || $reservation->payment_due_at->isFuture()) {
                return;
            }

            $order = Order::query()->where('checkout_token', $reservation->token)
                ->where('user_id', $reservation->user_id)->lockForUpdate()->firstOrFail();
            $transaction = $order->transactions()->where('gateway', PaymentGateway::DEMO)
                ->where('status', TransactionStatus::PENDING)->first();

            if (! $transaction) {
                return;
            }

            $reason = $reservation->verified_at === null ? 'otp_expired' : null;
            if ($reason === null && ! $this->orders->allocate($reservation, $order)) {
                $reason = 'stock_unavailable';
            }

            if ($reason !== null) {
                $reservation->update(['status' => CheckoutReservation::FAILED]);
                $transaction->update(['status' => TransactionStatus::FAILED, 'payload' => ['reason' => $reason]]);
                $order->update(['status' => OrderStatus::CANCELLED, 'payment_status' => PaymentStatus::FAILED]);
                (new CustomerOrderUpdate(
                    $order,
                    $reason === 'otp_expired' ? 'Payment expired' : 'Stock unavailable',
                    $reason === 'otp_expired' ? 'The test payment expired. Start a new checkout to try again.'
                        : 'Stock in your delivery warehouse is no longer available. Review your bag to try again.',
                ))->dispatch($order->user);

                return;
            }

            $transaction->update(['status' => TransactionStatus::TEST_PAID]);
            $this->orders->confirm($order, PaymentStatus::TEST_PAID);
        }, attempts: 3);
    }

    public function settleDue(): void
    {
        CheckoutReservation::query()->where('status', CheckoutReservation::PENDING)
            ->where('payment_due_at', '<=', now())
            ->whereExists(fn ($orders) => $orders->from('orders')
                ->whereColumn('orders.checkout_token', 'checkout_reservations.token')
                ->whereColumn('orders.user_id', 'checkout_reservations.user_id')
                ->where('orders.payment_method', PaymentMethod::TEST_CARD))
            ->select('id')->eachById(function (CheckoutReservation $reservation): void {
                try {
                    $this->settle($reservation->id);
                } catch (Throwable $exception) {
                    report($exception);
                }
            }, 100);
    }
}
