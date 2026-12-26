<?php

namespace App\Constants;

final class FileDestinations
{
    public const RETAIL_SKU_QR = FileConstants::CATALOGUE_DIRECTORY.'/product/:id/sku-qr/:filename';

    public const WHOLESALE_SKU_QR = FileConstants::CATALOGUE_DIRECTORY.'/wholesale-product/:id/sku-qr/:filename';

    public const SKU_QR_ASSET_PATTERN = '(?:product|wholesale-product)/[0-9]+/sku-qr/[a-zA-Z0-9_-]+\.svg';
}
