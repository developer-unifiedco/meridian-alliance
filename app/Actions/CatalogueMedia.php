<?php

namespace App\Actions;

use App\Constants\FileConstants;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Product;
use App\Models\WholesaleProduct;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

final class CatalogueMedia
{
    /** @return array{fileBytes: int, postBytes: int, files: int} */
    public static function galleryUploadLimits(): array
    {
        return [
            'fileBytes' => min(4096 * 1024, ini_parse_quantity(ini_get('upload_max_filesize') ?: '4M') ?: PHP_INT_MAX),
            'postBytes' => ini_parse_quantity(ini_get('post_max_size') ?: '0'),
            'files' => min(20, (int) ini_get('max_file_uploads')),
        ];
    }

    public static function path(Product|WholesaleProduct|Category|Collection|Brand $record, string $filename): string
    {
        $template = match (true) {
            $record instanceof Product => FileConstants::PRODUCT_IMAGE,
            $record instanceof WholesaleProduct => FileConstants::WHOLESALE_PRODUCT_IMAGE,
            $record instanceof Category => FileConstants::CATEGORY_IMAGE,
            $record instanceof Collection => FileConstants::COLLECTION_IMAGE,
            default => FileConstants::BRAND_IMAGE,
        };

        return file_destination($template, ['id' => $record->getKey(), 'filename' => $filename]);
    }

    public static function store(Product|WholesaleProduct|Category|Collection|Brand $record, UploadedFile $file, string $field = 'image'): string
    {
        $path = self::path($record, WebpUpload::filename($file));
        WebpUpload::store($file, FileConstants::CATALOGUE_DISK, self::key($path), $field);

        return $path;
    }

    public static function key(string $path): string
    {
        return Str::after(ltrim($path, '/'), FileConstants::CATALOGUE_DIRECTORY.'/');
    }

    public static function delete(string $path): void
    {
        Storage::disk(FileConstants::CATALOGUE_DISK)->delete(self::key($path));
    }
}
