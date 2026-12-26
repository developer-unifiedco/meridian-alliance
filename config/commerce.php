<?php

return [
    'customer_auth' => env('CUSTOMER_AUTH', 'both'),
    'vat_registration_confirmed' => env('MERIDIAN_VAT_REGISTRATION_CONFIRMED', false),
    'default_shopping_country' => env('DEFAULT_SHOPPING_COUNTRY', 'QA'),
    'demo_checkout' => env('COMMERCE_DEMO_CHECKOUT', env('APP_ENV', 'production') !== 'production'),
    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_REDIRECT_URI', '/auth/google/callback'),
    ],
    'reindex_queue' => [
        'driver' => 'database',
        'connection' => null,
        'table' => env('DB_QUEUE_TABLE', 'jobs'),
        'queue' => 'chatbot-reindex',
        'retry_after' => 1860,
        'after_commit' => false,
    ],
];
