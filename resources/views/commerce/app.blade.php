@php
    $commerceVite = app('commerce.vite');
    $component = $page['component'] ?? '';
    $isAdmin = request()->is('admin', 'admin/*');
    $isMeridianCommerce = in_array($component, ['product-details', 'discover', 'catalogue-directory', 'checkout', 'checkout-bag']);
    $isStorefront = $isMeridianCommerce || in_array($component, ['products'])
        || str_starts_with($component, 'customer-orders/')
        || str_starts_with($component, 'customer-account/')
        || str_starts_with($component, 'customer-support/')
        || str_starts_with($component, 'auth/');
    $storefrontLanguage = $isStorefront && ! $isAdmin ? \App\Support\StorefrontLocale::language() : 'en';
@endphp
<!DOCTYPE html>
<html lang="{{ $storefrontLanguage }}" dir="{{ $storefrontLanguage === 'ar' ? 'rtl' : 'ltr' }}" @class(['dark' => ! $isStorefront && ($appearance ?? 'system') == 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">

        {{-- Inline script to detect system dark mode preference and apply it immediately --}}
        @if (! $isStorefront)
        <script>
            (function() {
                const appearance = '{{ $appearance ?? "system" }}';

                if (appearance === 'system') {
                    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

                    if (prefersDark) {
                        document.documentElement.classList.add('dark');
                    }
                }
            })();
        </script>
        @endif

        {{-- Inline style to set the HTML background color based on our theme in app.css --}}
        <style>
            html {
                background-color: {{ $isStorefront && ! $isMeridianCommerce ? '#f7f4eb' : '#ffffff' }};
            }

            @if (! $isStorefront)
            html.dark {
                background-color: oklch(0.145 0 0);
            }
            @endif
        </style>

        <meta name="theme-color" content="{{ $isMeridianCommerce ? '#ffffff' : ($isStorefront ? '#f7f4eb' : ($isAdmin ? '#ece7de' : '#87615f')) }}">
        @if ($isStorefront)
            <meta name="csrf-token" content="{{ csrf_token() }}">
            <link rel="icon" href="/meridian-assets/assets/icons/meridian-192.png">
        @elseif ($isAdmin)
            <link rel="icon" href="/meridian-assets/assets/icons/meridian-192.png" sizes="192x192" type="image/png">
            <link rel="manifest" href="/commerce-assets/admin.webmanifest">
            <link rel="apple-touch-icon" sizes="180x180" href="/meridian-assets/assets/icons/meridian-180.png">
        @else
            <link rel="icon" href="/meridian-assets/assets/icons/meridian-192.png" type="image/png">
            <link rel="apple-touch-icon" sizes="180x180" href="/meridian-assets/assets/icons/meridian-180.png">
        @endif

        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400;1,500&display=swap" rel="stylesheet">

        {{ $commerceVite->fonts() }}
        {{ $commerceVite->reactRefresh() }}
        {{ $commerceVite(['resources/commerce/css/app.css', 'resources/commerce/js/app.tsx']) }}
        <x-inertia::head>
            @foreach ($page['props']['head'] as $tag)
                {!! $tag !!}
            @endforeach
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        <x-inertia::app />
        @if ($component === 'products' || (in_array($component, ['product-details', 'discover', 'catalogue-directory']) && ! app(\Inertia\Ssr\SsrState::class)->dispatch()))
            @include('commerce.seo.storefront', ['props' => $page['props']])
        @endif
    </body>
</html>
