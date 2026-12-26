<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>Email preferences | Meridian Alliance</title>
    <style>
        body { margin: 0; color: #112b50; background: #f7f4eb; font: 16px/1.55 system-ui, sans-serif; }
        main { width: min(36rem, calc(100% - 3rem)); margin: 14vh auto; }
        h1 { line-height: 1.1; }
        button, a { display: inline-flex; align-items: center; min-height: 44px; }
        button { padding: 0 16px; color: white; background: #112b50; border: 0; border-radius: 8px; font: inherit; cursor: pointer; }
        a { color: inherit; }
        :focus-visible { outline: 2px solid #112b50; outline-offset: 4px; }
    </style>
</head>
<body>
    <main>
        @if ($updated)
            <h1>You’re unsubscribed</h1>
            <p>You’ll still receive emails about orders and your account.</p>
            <a href="/">Go to Meridian Alliance</a>
        @else
            <h1>Unsubscribe from Meridian offers</h1>
            <p>This stops product updates and offers. Order and account emails will continue.</p>
            <form action="{{ $action }}" method="post">
                @csrf
                <button type="submit">Unsubscribe</button>
            </form>
        @endif
    </main>
</body>
</html>
