<?php

namespace App\Checkout;

use App\Models\Order;
use DateTimeInterface;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class MyFatoorahGateway
{
    private const array COUNTRIES = ['QA' => 'QAR', 'AE' => 'AED'];

    public function configured(string $country, string $currency): bool
    {
        return (self::COUNTRIES[$country] ?? null) === $currency
            && filled(config('services.myfatoorah.tokens.'.$country))
            && parse_url((string) config('app.url'), PHP_URL_SCHEME) === 'https';
    }

    /** @return array{id: string, url: string} */
    public function createInvoice(Order $order, string $country, DateTimeInterface $expires): array
    {
        $storefront = rtrim((string) config('app.url'), '/');
        $returnUrl = $storefront.route(
            'checkout.online.return',
            ['orderNumber' => $order->order_number],
            absolute: false,
        );
        $client = $this->client($country);
        $total = (float) $order->total_amount;
        $quote = $this->data($client->post('/v2/InitiatePayment', [
            'InvoiceAmount' => $total, 'CurrencyIso' => $order->currency_code,
        ]));
        $methods = collect($quote['PaymentMethods'] ?? [])->filter(fn (array $method) => ($method['PaymentCurrencyIso'] ?? null) === $order->currency_code
            && is_numeric($method['TotalAmount'] ?? null)
            && (int) round((float) $method['TotalAmount'] * 1000) === (int) round($total * 1000)
            && (int) ($method['PaymentMethodId'] ?? 0) > 0
        )->map(fn (array $method) => (int) $method['PaymentMethodId'])->unique()->values()->all();
        if ($methods === []) {
            throw new RuntimeException('MyFatoorah has no payment method matching the quoted amount and currency.');
        }

        $invoice = [
            'InvoiceValue' => $total,
            'DisplayCurrencyIso' => $order->currency_code,
            'InvoicePaymentMethods' => $methods,
            'CustomerName' => $order->user->name,
            'CustomerReference' => $order->payment_reference,
            'NotificationOption' => 'LNK',
            'CallBackUrl' => $returnUrl,
            'ErrorUrl' => $returnUrl,
            'ExpiryDate' => $expires->format(DATE_ATOM),
            'Language' => 'EN',
        ];
        if (filled(config('services.myfatoorah.webhook_secrets.'.$country))) {
            $invoice['WebhookUrl'] = $storefront.route('storefront.payments.myfatoorah', ['country' => $country], absolute: false);
        }
        $data = $this->data($client->post('/v2/SendPayment', $invoice));

        $id = (string) ($data['InvoiceId'] ?? '');
        $url = (string) ($data['InvoiceURL'] ?? '');
        $parts = parse_url($url);
        if (! preg_match('/\A[0-9]{1,100}\z/D', $id) || ($parts['scheme'] ?? null) !== 'https'
            || ! str_ends_with(strtolower($parts['host'] ?? ''), '.myfatoorah.com') || isset($parts['user']) || isset($parts['port'])) {
            throw new RuntimeException('MyFatoorah returned an invalid hosted invoice.');
        }

        return ['id' => $id, 'url' => $url];
    }

    public function status(string $country, string $invoiceId): array
    {
        return $this->data($this->client($country)->post('/v2/GetPaymentStatus', [
            'Key' => $invoiceId, 'KeyType' => 'InvoiceId',
        ]));
    }

    private function client(string $country): PendingRequest
    {
        $token = config('services.myfatoorah.tokens.'.$country);
        if (! isset(self::COUNTRIES[$country]) || blank($token)) {
            throw new RuntimeException('MyFatoorah credentials are missing for the order country.');
        }

        $host = config('services.myfatoorah.sandbox')
            ? 'https://apitest.myfatoorah.com'
            : 'https://api-'.strtolower($country).'.myfatoorah.com';

        return Http::baseUrl($host)->asJson()->acceptJson()->withToken($token)
            ->withoutRedirecting()->connectTimeout(5)->timeout(15);
    }

    private function data(Response $response): array
    {
        if (! $response->successful() || $response->json('IsSuccess') !== true || ! is_array($data = $response->json('Data'))) {
            throw new RuntimeException('MyFatoorah did not return a successful API response.');
        }

        return $data;
    }
}
