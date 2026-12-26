<noscript>
    <main class="wrap">
        @switch($component)
            @case('product-details')
                <h1>{{ $props['product']['name'] }}</h1>
                <p>{{ $props['product']['brand'] }}</p>
                <p>{{ $props['description'] }}</p>
                @if ($props['product']['image'])
                    <img src="{{ $props['product']['image'] }}" alt="{{ $props['product']['name'] }}" width="240">
                @endif
                <ul>
                    @foreach ($props['product']['variants'] as $variant)
                        <li>{{ $variant['name'] }} · {{ $variant['currency'] ?? $props['product']['currency'] }} {{ number_format($variant['price'], 3) }}</li>
                    @endforeach
                </ul>
                @break
            @case('products')
                <h1>Shop sweets and snacks</h1>
                @if (!empty($props['products']['data']))
                    <ul>
                        @foreach ($props['products']['data'] as $product)
                            <li><a href="{{ $product['href'] }}">{{ $product['name'] }}</a></li>
                        @endforeach
                    </ul>
                    @if ($props['products']['prev_page_url'])
                        <a href="{{ $props['products']['prev_page_url'] }}">Previous page</a>
                    @endif
                    @if ($props['products']['next_page_url'])
                        <a href="{{ $props['products']['next_page_url'] }}">Next page</a>
                    @endif
                @else
                    <p>No products are available for this selection.</p>
                @endif
                @break
            @default
                @php($entries = $props['entries'] ?? $props['members'])
                <h1>{{ $props['record']['label'] ?? ucfirst($props['source']) }}</h1>
                @if ($props['description'] ?? null)
                    <p>{{ $props['description'] }}</p>
                @endif
                @foreach ($props['related'] ?? [] as $group => $links)
                    @if (count($links))
                        <h2>{{ ucfirst($group) }}</h2>
                        <ul>
                            @foreach ($links as $link)
                                <li><a href="{{ $link['href'] }}">{{ $link['label'] }}</a></li>
                            @endforeach
                        </ul>
                    @endif
                @endforeach
                <ul>
                    @foreach ($entries['data'] as $item)
                        <li><a href="{{ $item['href'] }}">{{ $item['label'] }}</a></li>
                    @endforeach
                </ul>
                @if ($entries['prev_page_url'])
                    <a href="{{ $entries['prev_page_url'] }}">Previous page</a>
                @endif
                @if ($entries['next_page_url'])
                    <a href="{{ $entries['next_page_url'] }}">Next page</a>
                @endif
        @endswitch
        <nav aria-label="Storefront"><a href="/">Home</a> · <a href="/shop">Shop all products</a> · <a href="/categories">Categories</a> · <a href="/brands">Brands</a> · <a href="/collections">Collections</a></nav>
    </main>
</noscript>
