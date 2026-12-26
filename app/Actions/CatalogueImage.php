<?php

namespace App\Actions;

use App\Constants\FileConstants;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Collection;
use App\Models\WholesaleProduct;
use Closure;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

class CatalogueImage
{
    public const RULES = ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048', 'dimensions:min_width=1,min_height=1'];

    public static function save(Brand|Category|Collection|WholesaleProduct $entry, array $attributes, ?UploadedFile $image, bool $remove, ?Closure $afterSave = null): void
    {
        $column = $entry instanceof Brand ? 'logo' : 'image';
        $storedPath = null;

        try {
            [$saved, $obsolete] = DB::transaction(function () use ($entry, $attributes, $column, $image, $remove, $afterSave, &$storedPath): array {
                if ($entry->exists) {
                    $entry = $entry->newQuery()->whereKey($entry->getKey())->lockForUpdate()->firstOrFail();
                }

                $previous = $entry->getAttribute($column);
                $entry->fill($attributes);
                if ($remove && $image === null) {
                    $entry->setAttribute($column, null);
                }
                $entry->save();
                if ($image !== null) {
                    $storedPath = CatalogueMedia::store($entry, $image);
                    $entry->setAttribute($column, $storedPath)->save();
                }

                $afterSave?->__invoke($entry);

                return [$entry, $previous !== $entry->getAttribute($column) ? $previous : null];
            });
        } catch (Throwable $exception) {
            if ($storedPath !== null && ! $entry->newQuery()->where($column, $storedPath)->exists()) {
                CatalogueMedia::delete($storedPath);
            }
            throw $exception;
        }

        self::deleteAfterCommit($saved, $obsolete);
    }

    public static function deleteAfterCommit(Brand|Category|Collection|WholesaleProduct $entry, ?string $path): void
    {
        if ($path === null) {
            return;
        }

        $directory = dirname(CatalogueMedia::path($entry, 'image'));
        if (dirname($path) === $directory) {
            DB::afterCommit(fn () => CatalogueMedia::delete($path));

            return;
        }

        if ($entry instanceof WholesaleProduct) {
            return;
        }

        [$directory, $disk] = match (true) {
            $entry instanceof Brand => [FileConstants::LEGACY_BRAND_IMAGES, 'brand_images'],
            $entry instanceof Category => [FileConstants::LEGACY_CATEGORY_IMAGES, 'category_images'],
            default => [FileConstants::LEGACY_COLLECTION_IMAGES, 'collection_images'],
        };
        if (dirname($path) === $directory && preg_match('/^[a-zA-Z0-9]{40}\.(?:png|jpe?g|webp)$/D', basename($path))) {
            DB::afterCommit(fn () => Storage::disk($disk)->delete(basename($path)));
        }
    }
}
