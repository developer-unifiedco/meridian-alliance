Meridian Alliance

{!! $title !!}
Order {!! $number !!}
@foreach ($introLines as $line)

{!! $line !!}
@endforeach

{!! $actionText !!}
{!! $actionUrl !!}
@if ($details->resolution !== [])

{{ $details->returnItems !== [] ? 'Return details' : 'What changed' }}
@foreach ($details->resolution as $name => $value)
{!! $name !!}: {!! $value !!}{{ "\n" }}
@endforeach
@foreach ($details->returnItems as $item)
@php($variant = filled($item['variant']) ? ' ('.$item['variant'].')' : '')
{!! $item['quantity'] !!} × {!! $item['name'].$variant."\n" !!}
@endforeach
@endif

Order summary
@foreach ($details->summary as $name => $value)
{!! $name !!}: {!! $value !!}{{ "\n" }}
@endforeach
@if ($details->items !== [])

Items ordered
@foreach ($details->items as $item)
@php($variant = filled($item['variant']) ? ' ('.$item['variant'].')' : '')
@php($sku = $admin && filled($item['sku']) ? ' [SKU '.$item['sku'].']' : '')
{!! $item['quantity'] !!} × {!! $item['name'].$variant.$sku !!}, {!! $item['unitPrice'] !!} each, {!! $item['total'] !!} total{{ "\n" }}
@endforeach
@endif

Price breakdown
@foreach ($details->totals as $name => $value)
{!! $name !!}: {!! $value !!}{{ "\n" }}
@endforeach
@if ($details->delivery !== [] || $details->trackingUrl || ($admin ? $details->warehouse : $details->address !== []))

Delivery
@if ($admin && $details->warehouse)
Warehouse: {!! $details->warehouse !!}{{ "\n" }}
@endif
@foreach ($details->delivery as $name => $value)
{!! $name !!}: {!! $value !!}{{ "\n" }}
@endforeach
@if (! $admin && $details->address !== [])
Delivery address
@foreach ($details->address as $line)
{!! $line !!}{{ "\n" }}
@endforeach
@endif
@if ($details->trackingUrl)
Track shipment: {!! $details->trackingUrl !!}{{ "\n" }}
@endif
@endif
