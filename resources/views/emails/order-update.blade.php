<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }} | {{ $number }}</title>
    <style>
        a:focus-visible { outline: 2px solid #214d84; outline-offset: 4px; }
        .order-action:hover { background:#214d84 !important; }
        @media (max-width: 480px) {
            .email-gutter { padding-right: 12px !important; padding-left: 12px !important; }
            .email-content { padding-right: 18px !important; padding-left: 18px !important; }
        }
    </style>
</head>
<body style="margin:0; background:#f1f4f8; color:#152238; font-family:Tahoma, Arial, sans-serif; font-size:16px; line-height:1.5;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f4f8;">
    <tr>
        <td align="center" class="email-gutter" style="padding:24px 20px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px; background:#ffffff; border:1px solid #dbe2eb; border-collapse:separate; border-spacing:0;">
                <tr>
                    <td class="email-content" style="padding:14px 32px; background:#112b50; color:#ffffff; font-size:16px; font-weight:bold;">
                        <span translate="no">Meridian Alliance</span>
                    </td>
                </tr>
                <tr>
                    <td class="email-content" style="padding:24px 32px 32px;">
                        <main>
                            <h1 style="margin:0 0 4px; color:#112b50; font-size:26px; line-height:1.2; text-wrap:balance;">{{ $title }}</h1>
                            <p style="margin:0 0 14px; color:#45566d;">Order <span translate="no">{{ $number }}</span></p>
                            @foreach ($introLines as $line)
                                <p style="margin:0 0 12px; overflow-wrap:anywhere;">{{ $line }}</p>
                            @endforeach
                            <p style="margin:18px 0 22px;">
                                <a class="order-action" href="{{ $actionUrl }}" style="display:inline-block; padding:12px 18px; border-radius:6px; background:#112b50; color:#ffffff; font-weight:bold; text-decoration:none;">{{ $actionText }}</a>
                            </p>

                            @if ($details->resolution !== [])
                                <h2 style="margin:24px 0 6px; color:#112b50; font-size:18px;">{{ $details->returnItems !== [] ? 'Return details' : 'What changed' }}</h2>
                                @include('emails.order-facts', ['rows' => $details->resolution, 'label' => 'Order update details'])
                                @if ($details->returnItems !== [])
                                    <ul style="margin:10px 0 0; padding-left:20px; overflow-wrap:anywhere;">
                                        @foreach ($details->returnItems as $item)
                                            <li>{{ $item['quantity'] }} × {{ $item['name'] }}@if (filled($item['variant'])) ({{ $item['variant'] }})@endif</li>
                                        @endforeach
                                    </ul>
                                @endif
                            @endif

                            <h2 style="margin:24px 0 6px; color:#112b50; font-size:18px;">Order summary</h2>
                            @include('emails.order-facts', ['rows' => $details->summary, 'label' => 'Order summary'])

                            @if ($details->items !== [])
                                <h2 style="margin:24px 0 6px; color:#112b50; font-size:18px;">Items ordered</h2>
                                <table aria-label="Items ordered" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse; table-layout:fixed; font-size:14px;">
                                    <thead>
                                        <tr style="background:#f1f4f8; color:#263852;">
                                            <th scope="col" align="left" style="padding:8px 6px;">Item</th>
                                            <th scope="col" align="right" width="48" style="padding:8px 4px;">Qty</th>
                                            <th scope="col" align="right" width="96" style="padding:8px 6px;">Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        @foreach ($details->items as $item)
                                            <tr>
                                                <th scope="row" align="left" style="padding:10px 6px; border-bottom:1px solid #dbe2eb; overflow-wrap:anywhere; vertical-align:top;">
                                                    {{ $item['name'] }}
                                                    @if (filled($item['variant']))
                                                        <div style="color:#45566d; font-weight:normal;">{{ $item['variant'] }}</div>
                                                    @endif
                                                    @if ($admin && filled($item['sku']))
                                                        <div style="color:#45566d; font-weight:normal;">SKU <span translate="no">{{ $item['sku'] }}</span></div>
                                                    @endif
                                                    <div style="color:#45566d; font-weight:normal;">{{ $item['unitPrice'] }} each</div>
                                                </th>
                                                <td align="right" style="padding:10px 4px; border-bottom:1px solid #dbe2eb; vertical-align:top; font-variant-numeric:tabular-nums;">{{ $item['quantity'] }}</td>
                                                <td align="right" style="padding:10px 6px; border-bottom:1px solid #dbe2eb; vertical-align:top; font-variant-numeric:tabular-nums; overflow-wrap:anywhere;">{{ $item['total'] }}</td>
                                            </tr>
                                        @endforeach
                                    </tbody>
                                </table>
                            @endif

                            <h2 style="margin:24px 0 6px; color:#112b50; font-size:18px;">Price breakdown</h2>
                            @include('emails.order-facts', ['rows' => $details->totals, 'label' => 'Price breakdown', 'money' => true])

                            @if ($details->delivery !== [] || $details->trackingUrl || ($admin ? $details->warehouse : $details->address !== []))
                                <h2 style="margin:24px 0 6px; color:#112b50; font-size:18px;">Delivery</h2>
                                @if ($details->delivery !== [] || ($admin && $details->warehouse))
                                    @include('emails.order-facts', [
                                        'rows' => $admin && $details->warehouse ? ['Warehouse' => $details->warehouse, ...$details->delivery] : $details->delivery,
                                        'label' => 'Delivery details',
                                    ])
                                @endif
                                @if (! $admin && $details->address !== [])
                                    <p style="margin:12px 0 0; overflow-wrap:anywhere;"><strong>Delivery address</strong><br>
                                        @foreach ($details->address as $line)
                                            {{ $line }}@unless ($loop->last)<br>@endunless
                                        @endforeach
                                    </p>
                                @endif
                                @if ($details->trackingUrl)
                                    <p style="margin:12px 0 0;"><a href="{{ $details->trackingUrl }}" style="display:inline-block; padding:12px 0; color:#214d84; font-weight:bold; text-decoration:underline;">Track shipment</a></p>
                                @endif
                            @endif
                        </main>
                    </td>
                </tr>
            </table>
        </td>
    </tr>
</table>
</body>
</html>
