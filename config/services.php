<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'meridian' => [
        'wholesale_email' => env('MERIDIAN_WHOLESALE_EMAIL', 'meridianallianceuae@gmail.com'),
    ],

    'stripe' => [
        'secret' => env('STRIPE_SECRET'),
        'webhook_secret' => env('STRIPE_WEBHOOK_SECRET'),
        'markets' => array_values(array_filter(array_map('trim', explode(',', (string) env('STRIPE_MARKETS', ''))))),
    ],

    'myfatoorah' => [
        'sandbox' => env('MYFATOORAH_SANDBOX', false),
        'tokens' => ['QA' => env('MYFATOORAH_QA_TOKEN'), 'AE' => env('MYFATOORAH_AE_TOKEN')],
        'webhook_secrets' => ['QA' => env('MYFATOORAH_QA_WEBHOOK_SECRET'), 'AE' => env('MYFATOORAH_AE_WEBHOOK_SECRET')],
    ],

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
