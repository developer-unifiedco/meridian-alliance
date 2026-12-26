<?php

use App\Constants\FileConstants;
use App\Support\SupabaseStorage;

$paths = [
    FileConstants::CATALOGUE_DIRECTORY => FileConstants::CATALOGUE_DISK,
    FileConstants::LEGACY_BRAND_IMAGES => 'brand_images',
    FileConstants::HOMEPAGE_DIRECTORY => 'homepage_images',
    FileConstants::MEGA_MENU_DIRECTORY => 'mega_menu_images',
    FileConstants::LEGACY_CATEGORY_IMAGES => 'category_images',
    FileConstants::LEGACY_COLLECTION_IMAGES => 'collection_images',
];

$mode = env('COMMERCE_STORAGE', env('SUPABASE_STORAGE_ENABLED', false) ? 'supabase' : 'local');
$disks = [];
$publicBucket = null;
$privateBucket = null;
$publicUrl = null;
$cloud = [];

if ($mode === 'supabase') {
    $publicBucket = env('SUPABASE_PUBLIC_BUCKET', 'storefront-media');
    $privateBucket = env('SUPABASE_PRIVATE_BUCKET', 'order-payment-proofs');
    $publicUrl = rtrim((string) env('SUPABASE_URL'), '/').'/storage/v1/object/public/'.$publicBucket;
    $cloud = [
        'key' => env('SUPABASE_S3_ACCESS_KEY_ID'),
        'secret' => env('SUPABASE_S3_SECRET_ACCESS_KEY'),
        'region' => env('SUPABASE_S3_REGION'),
        'endpoint' => env('SUPABASE_S3_ENDPOINT'),
        'use_path_style_endpoint' => true,
        'request_checksum_calculation' => 'when_required',
        'response_checksum_validation' => 'when_required',
        'options' => [
            'before_upload' => [SupabaseStorage::class, 'omitAcl'],
            'mup_threshold' => PHP_INT_MAX,
        ],
    ];
} elseif ($mode === 'aws') {
    $publicBucket = env('COMMERCE_AWS_PUBLIC_BUCKET');
    $privateBucket = env('COMMERCE_AWS_PRIVATE_BUCKET');
    $publicUrl = env('COMMERCE_AWS_PUBLIC_URL');
    $cloud = [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
        'endpoint' => env('AWS_ENDPOINT'),
        'use_path_style_endpoint' => (bool) env('AWS_USE_PATH_STYLE_ENDPOINT', false),
        'options' => ['before_upload' => [SupabaseStorage::class, 'omitAcl']],
    ];
} elseif ($mode !== 'local') {
    throw new InvalidArgumentException('COMMERCE_STORAGE must be local, supabase or aws.');
}

if ($mode !== 'local' && (! $publicBucket || ! $privateBucket || $publicBucket === $privateBucket)) {
    throw new InvalidArgumentException('Commerce requires separate public media and private payment-proof buckets.');
}

foreach ($paths as $path => $disk) {
    $disks[$disk] = $mode === 'local'
        ? ['driver' => 'local', 'root' => public_path($path), 'visibility' => 'public', 'throw' => true]
        : [...$cloud, 'driver' => 's3', 'bucket' => $publicBucket, 'root' => $path, 'url' => $publicUrl, 'throw' => true];
}

if ($mode !== 'local') {
    $disks['commerce_payment_proofs'] = [...$cloud, 'driver' => 's3', 'bucket' => $privateBucket, 'throw' => true];
    $disks['commerce_admin_avatars'] = [...$cloud, 'driver' => 's3', 'bucket' => $privateBucket, 'throw' => true];
}

$disks['commerce_order_invoices'] = $mode === 'local'
    ? ['driver' => 'local', 'root' => storage_path('app/private/order-invoices'), 'visibility' => 'private', 'throw' => true]
    : [...$cloud, 'driver' => 's3', 'bucket' => $privateBucket, 'root' => 'order-invoices', 'throw' => true];

return [
    'disks' => $disks,
    'public_uploads' => $mode === 'local' ? [] : $paths,
    'payment_proofs_disk' => $mode === 'local' ? 'local' : 'commerce_payment_proofs',
    'admin_avatars_disk' => $mode === 'local' ? 'local' : 'commerce_admin_avatars',
];
