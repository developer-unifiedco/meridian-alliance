<?php

namespace App\Http\Controllers;

use App\Checkout\StripeCheckout;
use App\Checkout\StripeGateway;
use App\Checkout\StripeRefunds;
use App\Constants\PaymentGateway;
use App\Models\Transaction;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Stripe\Exception\SignatureVerificationException;
use Stripe\Webhook;

final class StripeWebhookController
{
    private const array CHECKOUT_EVENTS = [
        'checkout.session.completed', 'checkout.session.async_payment_succeeded',
        'checkout.session.async_payment_failed', 'checkout.session.expired',
    ];

    private const array REFUND_EVENTS = ['refund.created', 'refund.updated', 'refund.failed'];

    public function __invoke(Request $request, StripeGateway $gateway, StripeCheckout $checkout, StripeRefunds $refunds): Response
    {
        $secret = config('services.stripe.webhook_secret');
        abort_unless(is_string($secret) && str_starts_with($secret, 'whsec_'), 503);

        try {
            $event = Webhook::constructEvent($request->getContent(), (string) $request->header('Stripe-Signature'), $secret);
        } catch (SignatureVerificationException|\UnexpectedValueException) {
            abort(400);
        }
        abort_unless($event->livemode === $gateway->live(), 400);

        $object = $event->data->object;
        $checkoutEvent = in_array($event->type, self::CHECKOUT_EVENTS, true);
        $refundEvent = in_array($event->type, self::REFUND_EVENTS, true);
        if ($checkoutEvent || $refundEvent) {
            $reference = $checkoutEvent ? ($object->metadata->meridian_payment ?? null) : ($object->metadata->meridian_refund ?? null);
            if (is_string($reference) && ($attempt = Transaction::query()->useWritePdo()
                ->where('gateway', PaymentGateway::STRIPE)->where('reference', $reference)->first())) {
                if ($checkoutEvent) {
                    $checkout->reconcile($attempt, $object->id, asyncFailed: $event->type === 'checkout.session.async_payment_failed');
                } else {
                    $refunds->reconcile($attempt, $object->id);
                }
            }
        }

        return response()->noContent();
    }
}
