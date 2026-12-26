<?php

namespace App\Actions;

use App\Constants\FileConstants;
use App\Constants\FileDestinations;
use App\Models\ProductVariant;
use App\Models\WholesaleVariant;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

final class SkuQrCodes
{
    /** @var array<string, array{class-string<ProductVariant|WholesaleVariant>, string}> */
    private array $written = [];

    /** @param Closure(self): void $save */
    public static function save(Closure $save): void
    {
        $codes = new self;

        try {
            $save($codes);
        } catch (Throwable $failure) {
            foreach ($codes->written as $path => [$model, $filename]) {
                try {
                    // An after-commit action can fail even though the new filename was saved.
                    if (! $model::query()->useWritePdo()->where('qr_code_filename', $filename)->exists()) {
                        CatalogueMedia::delete($path);
                    }
                } catch (Throwable $cleanup) {
                    report($cleanup);
                }
            }

            throw $failure;
        }
    }

    public function prepare(ProductVariant|WholesaleVariant $variant, string $field = 'sku'): void
    {
        $previous = $variant->getAttribute('qr_code_filename');

        try {
            $disk = Storage::disk(FileConstants::CATALOGUE_DISK);
            if ($previous && ! $variant->isDirty('sku') && $disk->exists(CatalogueMedia::key(self::path($variant, $previous)))) {
                return;
            }

            $sku = (string) $variant->getAttribute('sku');
            $stem = Str::limit(Str::slug($sku), 64, '') ?: 'sku';
            // Each write gets its own file so cleanup cannot delete a concurrent replacement.
            $filename = $stem.'-'.Str::ulid().'.svg';
            $path = self::path($variant, $filename);
            $writer = new Writer(new ImageRenderer(new RendererStyle(320), new SvgImageBackEnd));
            $image = $writer->writeString($sku, 'UTF-8');

            $this->written[$path] = [$variant::class, $filename];
            if (! $disk->put(CatalogueMedia::key($path), $image, ['ContentType' => 'image/svg+xml'])) {
                throw new RuntimeException('The SKU QR image could not be written.');
            }
        } catch (Throwable $failure) {
            report($failure);

            throw ValidationException::withMessages([$field => 'The QR image for this SKU could not be saved. Try again.']);
        }

        self::retire($variant);
        $variant->setAttribute('qr_code_filename', $filename);
    }

    public static function retire(ProductVariant|WholesaleVariant $variant): void
    {
        $filename = $variant->getAttribute('qr_code_filename');
        if (! $filename) {
            return;
        }

        $path = self::path($variant, $filename);
        DB::afterCommit(static function () use ($path): void {
            try {
                CatalogueMedia::delete($path);
            } catch (Throwable $failure) {
                report($failure);
            }
        });
    }

    public static function path(ProductVariant|WholesaleVariant $variant, string $filename): string
    {
        $wholesale = $variant instanceof WholesaleVariant;

        return file_destination($wholesale ? FileDestinations::WHOLESALE_SKU_QR : FileDestinations::RETAIL_SKU_QR, [
            'id' => $variant->getAttribute($wholesale ? 'wholesale_product_id' : 'product_id'),
            'filename' => $filename,
        ]);
    }
}
