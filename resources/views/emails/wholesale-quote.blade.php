<h1>Wholesale quotation request</h1>
<p>
    {{ $quote->company }}<br>
    Delivery country {{ $country }}
    @if ($quote->destination)<br>{{ $quote->destination }}@endif
</p>
<p>Contact {{ $quote->email }}. Review this request in the <a href="{{ route('admin.wholesale-quotes.index', ['quote' => $quote->reference]) }}">wholesale inbox</a>.</p>
<table cellpadding="8" style="text-align: left; border-collapse: collapse">
    <thead><tr><th>SKU</th><th>Product</th><th>Carton size</th><th>Cartons</th></tr></thead>
    <tbody>
        @foreach ($quote->items as $item)
            <tr>
                <td>{{ $item['sku'] }}</td>
                <td>{{ $item['name'] }}</td>
                <td>{{ $item['pack'] }}@if ($item['weight']) ({{ $item['weight'] }})@endif</td>
                <td>{{ $item['cartons'] }}</td>
            </tr>
        @endforeach
    </tbody>
</table>
<p>Total cartons requested &nbsp; {{ array_sum(array_column($quote->items, 'cartons')) }}</p>
