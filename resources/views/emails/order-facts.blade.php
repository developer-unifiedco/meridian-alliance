<table aria-label="{{ $label }}" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse; table-layout:fixed; font-size:14px;">
    <tbody>
        @foreach ($rows as $name => $value)
            <tr @if ($name === 'Order total') style="background:#f1f4f8; color:#112b50;" @endif>
                <th scope="row" align="left" width="40%" style="padding:7px 6px; border-bottom:1px solid #dbe2eb; vertical-align:top; overflow-wrap:anywhere;">{{ $name }}</th>
                <td align="{{ ($money ?? false) ? 'right' : 'left' }}" style="padding:7px 6px; border-bottom:1px solid #dbe2eb; font-variant-numeric:tabular-nums; overflow-wrap:anywhere;">
                    @if (in_array($name, ['Order total', 'Due on delivery'], true))
                        <strong>{{ $value }}</strong>
                    @else
                        {{ $value }}
                    @endif
                </td>
            </tr>
        @endforeach
    </tbody>
</table>
