<?php

namespace App\Orders;

use App\Constants\PaymentMethod;
use App\Constants\PaymentStatus;
use App\Jobs\GenerateOrderInvoice;
use App\Models\Order;
use App\Support\CurrencyPrecision;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

final class OrderInvoice
{
    public const string DISK = 'commerce_order_invoices';

    public static function enqueue(Order $order): void
    {
        if (! $order->hasBeenConfirmed() || $order->invoice_generated_at || $order->invoice_failed_at) {
            return;
        }

        $id = $order->id;
        DB::afterCommit(static function () use ($id): void {
            try {
                GenerateOrderInvoice::dispatch($id);
            } catch (Throwable $exception) {
                report($exception);
            }
        });
    }

    public function prepare(int $orderId): void
    {
        $order = Order::query()->find($orderId);
        if (! $order || ! $order->hasBeenConfirmed() || $order->invoice_generated_at) {
            return;
        }

        $order->load(['warehouse:id,timezone', 'items' => fn ($items) => $items->orderBy('id')]);
        $pdf = $this->pdf($order);

        DB::transaction(function () use ($orderId, $pdf): void {
            $current = Order::query()->lockForUpdate()->find($orderId);
            if (! $current || ! $current->hasBeenConfirmed() || $current->invoice_generated_at) {
                return;
            }

            if (! Storage::disk(self::DISK)->put($this->path($current), $pdf)) {
                throw new RuntimeException('Unable to store the order invoice.');
            }

            $current->forceFill(['invoice_generated_at' => now(), 'invoice_failed_at' => null])->save();
        });
    }

    public function download(Order $order): StreamedResponse
    {
        abort_unless($order->invoice_generated_at, 404);
        $path = $this->path($order);
        $disk = Storage::disk(self::DISK);
        abort_unless($disk->exists($path), 404);

        return $disk->download($path, 'invoice-'.Str::slug($order->order_number).'.pdf', [
            'Content-Type' => 'application/pdf',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function path(Order $order): string
    {
        return $order->id.'.pdf';
    }

    public function pdf(Order $order): string
    {
        $precision = CurrencyPrecision::for($order->currency_code);
        $currency = $order->currency_code;
        $html = view('commerce.orders.invoice', [
            'order' => $order,
            'date' => ($order->confirmed_at ?? $order->created_at)?->toImmutable()->setTimezone($order->deliveryTimeZone())->format('j M Y'),
            'paymentStatus' => PaymentStatus::label($order->payment_status),
            'paymentMethod' => PaymentMethod::label($order->payment_method) ?? $order->legacy_payment_method,
            'addressLines' => $order->deliveryAddressLines(),
            'amount' => fn (string $value): string => $currency.' '.number_format((float) $value, $precision),
            'tax' => $order->taxDetails(),
        ])->render();

        $pdf = new Dompdf(new Options([
            'defaultFont' => 'DejaVu Sans',
            'isRemoteEnabled' => false,
            'isPhpEnabled' => false,
            'isJavascriptEnabled' => false,
        ]));
        $pdf->setPaper('A4');
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->render();

        return $pdf->output();
    }
}
