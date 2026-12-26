<?php

namespace App\Constants;

final class FileConstants
{
    public const CATALOGUE_DISK = 'catalogue_media';

    public const CATALOGUE_DIRECTORY = 'commerce-assets/catalogue';

    public const PRODUCT_IMAGE = self::CATALOGUE_DIRECTORY.'/product/:id/:filename';

    public const WHOLESALE_PRODUCT_IMAGE = self::CATALOGUE_DIRECTORY.'/wholesale-product/:id/:filename';

    public const CATEGORY_IMAGE = self::CATALOGUE_DIRECTORY.'/category/:id/:filename';

    public const COLLECTION_IMAGE = self::CATALOGUE_DIRECTORY.'/collection/:id/:filename';

    public const BRAND_IMAGE = self::CATALOGUE_DIRECTORY.'/brand/:id/:filename';

    public const HOMEPAGE_DIRECTORY = 'commerce-assets/homepage';

    public const HOUSE_HOMEPAGE_IMAGES = self::HOMEPAGE_DIRECTORY.'/house';

    public const MEGA_MENU_DIRECTORY = 'commerce-assets/mega-menu';

    public const LEGACY_BRAND_IMAGES = 'commerce-assets/brands';

    public const LEGACY_CATEGORY_IMAGES = 'commerce-assets/categories';

    public const LEGACY_COLLECTION_IMAGES = 'commerce-assets/collections';
}
