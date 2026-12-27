<?php

namespace App\Checkout;

use App\Models\Order;
use App\Models\Transaction;
use RuntimeException;
use Stripe\Checkout\Session;
use Stripe\HttpClient\CurlClient;
use Stripe\Refund;
use Stripe\StripeClient;

class StripeGateway
{
    private const array MARKETS = ['AE' => 'AED', 'QA' => 'QAR'];

    public function configured(string $country, string $currency): bool
    {
        return (self::MARKETS[$country] ?? null) === $currency
            && in_array($country, config('services.stripe.markets'), true)
            && preg_match('/\A(?:rk|sk)_(?:live|test)_/', (string) config('services.stripe.secret')) === 1
            && str_starts_with((string) config('services.stripe.webhook_secret'), 'whsec_')
            && (parse_url((string) config('app.url'), PHP_URL_SCHEME) === 'https' || app()->environment('local', 'testing'));
    }

    public function live(): bool
    {
        return preg_match('/\A(?:rk|sk)_live_/', (string) config('services.stripe.secret')) === 1;
    }

    /** AED and QAR use two decimal places at Stripe. */
    public static function minor(string $amount): int
    {
        return intdiv((int) round((float) $amount * 1000) + 5, 10);
    }

    public static function decimal(int $minor): string
    {
        return number_format($minor / 100, 3, '.', '');
    }

    /** @return array<string, mixed> */
    public function checkoutParameters(Order $order, Transaction $payment, int $expires): array
    {
        $returnUrl = rtrim((string) config('app.url'), '/').route(
            'checkout.online.return', ['orderNumber' => $order->order_number], absolute: false,
        );

        return [
            'mode' => 'payment',
            'integration_identifier' => 'meridian-checkout-kzpmqtdv',
            'client_reference_id' => $payment->reference,
            'metadata' => ['meridian_payment' => $payment->reference],
            'success_url' => $returnUrl,
            'cancel_url' => $returnUrl,
            'expires_at' => $expires,
            'adaptive_pricing' => ['enabled' => false],
            'line_items' => [[
                'quantity' => 1,
                'price_data' => [
                    'currency' => strtolower($order->currency_code),
                    'unit_amount' => self::minor($payment->amount),
                    'product_data' => ['name' => 'Meridian Alliance order '.$order->order_number],
                ],
            ]],
        ];
    }

    public function createSession(Transaction $payment): Session
    {
        return $this->client()->checkout->sessions->create($payment->payload['checkout_parameters'], [
            'idempotency_key' => 'meridian-checkout-'.$payment->reference,
        ]);
    }

    public function session(string $id): Session
    {
        return $this->client()->checkout->sessions->retrieve($id, ['expand' => ['payment_intent']]);
    }

    public function expire(string $id): Session
    {
        return $this->client()->checkout->sessions->expire($id, [], ['idempotency_key' => 'meridian-expire-'.$id]);
    }

    public function createRefund(Transaction $refund): Refund
    {
        return $this->client()->refunds->create([
            'payment_intent' => $refund->payload['payment_reference'],
            'amount' => self::minor($refund->amount),
            'metadata' => ['meridian_refund' => $refund->reference],
        ], ['idempotency_key' => 'meridian-refund-'.$refund->reference]);
    }

    public function refund(string $id): Refund
    {
        return $this->client()->refunds->retrieve($id);
    }

    public function findRefund(Transaction $refund): ?Refund
    {
        $refunds = $this->client()->refunds->all(['payment_intent' => $refund->payload['payment_reference'], 'limit' => 100]);
        foreach ($refunds->autoPagingIterator() as $remote) {
            if (($remote->metadata->meridian_refund ?? null) === $refund->reference) {
                return $remote;
            }
        }

        return null;
    }

    private function client(): StripeClient
    {
        $key = config('services.stripe.secret');
        if (! is_string($key) || $key === '') {
            throw new RuntimeException('Stripe credentials are missing.');
        }

        CurlClient::instance()->setConnectTimeout(3);
        CurlClient::instance()->setTimeout(6);

        return new StripeClient($key);
    }
}
