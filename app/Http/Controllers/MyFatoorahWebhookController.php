<?php

namespace App\Http\Controllers;

use App\Checkout\HostedCheckoutPayment;
use App\Constants\PaymentGateway;
use App\Constants\TransactionStatus;
use App\Models\Transaction;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Throwable;

final class MyFatoorahWebhookController
{
    public function __invoke(Request $request, HostedCheckoutPayment $payments, string $country): Response
    {
        $secret = config('services.myfatoorah.webhook_secrets.'.$country);
        abort_unless(is_string($secret) && filled($secret), 404);

        $event = json_decode($request->getContent(), true);
        abort_unless(is_array($event), 400);
        if (! in_array(data_get($event, 'Event.Code'), [1, '1'], true)) {
            return response('');
        }

        $fields = ['Invoice.Id', 'Invoice.Status', 'Transaction.Status', 'Transaction.PaymentId', 'Invoice.ExternalIdentifier'];
        $signed = [];
        foreach ($fields as $field) {
            $value = data_get($event, 'Data.'.$field) ?? '';
            abort_unless((is_string($value) || is_int($value)) && preg_match('/\A[A-Za-z0-9_-]{0,150}\z/', (string) $value), 400);
            $signed[] = $field.'='.$value;
        }
        $invoiceId = (string) data_get($event, 'Data.Invoice.Id');
        abort_unless(preg_match('/\A[0-9]{1,100}\z/', $invoiceId), 400);

        $expected = base64_encode(hash_hmac('sha256', implode(',', $signed), $secret, true));
        abort_unless(hash_equals($expected, (string) $request->header('MyFatoorah-Signature')), 403);

        $attempt = Transaction::query()->where('gateway', PaymentGateway::MYFATOORAH)
            ->where('provider_invoice_id', $invoiceId)->where('status', TransactionStatus::PENDING)
            ->whereHas('order', fn (Builder $orders) => $orders->where('shipping_address->country_code', $country))
            ->first();
        if ($attempt) {
            try {
                $payments->refresh($attempt);
            } catch (Throwable $exception) {
                report($exception);

                return response('', 503);
            }
        }

        return response('');
    }
}
