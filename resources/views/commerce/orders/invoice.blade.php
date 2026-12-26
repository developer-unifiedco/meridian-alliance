<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Invoice {{ $order->order_number }}</title>
    <style>
        @page { margin: 46pt 48pt; }
        body { color: #142a46; font: 10pt/1.45 'DejaVu Sans', sans-serif; }
        h1 { margin: 5pt 0; font-size: 27pt; }
        h2 { margin: 0 0 4pt; font-size: 11pt; }
        p { margin: 0 0 2pt; }
        .brand { color: #6e4b15; font-size: 12pt; font-weight: bold; }
        .muted { color: #46546a; }
        .meta { margin: 20pt 0; }
        .meta td { padding: 0; border: 0; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        th, td { padding: 8pt 0; text-align: left; vertical-align: top; overflow-wrap: break-word; }
        thead th { border-bottom: 1pt solid #142a46; }
        tbody td { border-bottom: 0.5pt solid #cfd7df; }
        .numeric { text-align: right; padding-left: 4pt; }
        .totals { width: 286pt; margin: 14pt 0 0 auto; break-inside: avoid; page-break-inside: avoid; }
        .totals td { padding: 4pt 0; }
        .totals td:last-child { text-align: right; }
        .total td { padding-top: 8pt; border-bottom: 0; font-weight: bold; }
    </style>
</head>
<body>
    <p class="brand">Meridian Alliance</p>
    <h1>Invoice</h1>
    <p><strong>Order {{ $order->order_number }}</strong></p>
    @if ($date)
        <p class="muted">Issued {{ $date }}</p>
    @endif

    <table class="meta">
        <tr>
            <td style="padding: 0 14pt 0 0">
                <h2>Delivery address</h2>
                @forelse ($addressLines as $line)
                    <p>{{ $line }}</p>
                @empty
                    <p>Address unavailable</p>
                @endforelse
            </td>
            <td>
                <h2>Payment</h2>
                <p>{{ $paymentStatus }}</p>
                @if ($paymentMethod)
                    <p>{{ $paymentMethod }}</p>
                @endif
                @if ($order->payment_reference)
                    <p class="muted">Reference {{ $order->payment_reference }}</p>
                @endif
            </td>
        </tr>
    </table>

    <table>
        <thead>
            <tr>
                <th scope="col" style="width: 47%">Item</th>
                <th scope="col" class="numeric" style="width: 7%">Qty</th>
                <th scope="col" class="numeric" style="width: 23%">Unit price</th>
                <th scope="col" class="numeric" style="width: 23%">Amount</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($order->items as $item)
                <tr>
                    <td>
                        <strong>{{ $item->product_name }}</strong>
                        <p class="muted">{{ $item->variant_name }} · {{ $item->sku }}</p>
                    </td>
                    <td class="numeric">{{ $item->quantity }}</td>
                    <td class="numeric">{{ $amount($item->unit_price) }}</td>
                    <td class="numeric">{{ $amount($item->total_price) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <table class="totals">
        <tr><td>Subtotal</td><td>{{ $amount($order->subtotal) }}</td></tr>
        @if ((float) $order->discount_amount > 0)
            <tr>
                <td>Discount @if ($order->discount_code) · {{ $order->discount_code }} @endif</td>
                <td>−{{ $amount($order->discount_amount) }}</td>
            </tr>
        @endif
        <tr><td>Delivery</td><td>{{ $amount($order->shipping_amount) }}</td></tr>
        @if ($tax)
            <tr><td>{{ $tax['name'] }} ({{ (float) $tax['rate'] }}%)</td><td>{{ $amount($tax['amount']) }}</td></tr>
        @endif
        <tr class="total"><td>Order total</td><td>{{ $amount($order->total_amount) }}</td></tr>
    </table>
</body>
</html>
