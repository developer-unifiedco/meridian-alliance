<?php

namespace App\Actions;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Symfony\Component\Process\Exception\ProcessTimedOutException;
use Symfony\Component\Process\ExecutableFinder;
use Symfony\Component\Process\Process;

final class WebpUpload
{
    public static function filename(UploadedFile $file): string
    {
        return pathinfo($file->hashName(), PATHINFO_FILENAME).'.webp';
    }

    public static function store(UploadedFile $file, string $disk, string $path, string $field = 'image'): string
    {
        $imageType = getimagesize($file->getPathname())[2] ?? null;
        $format = match ($imageType) {
            IMAGETYPE_JPEG => 'jpeg',
            IMAGETYPE_PNG => 'png',
            IMAGETYPE_WEBP => 'webp',
            IMAGETYPE_GIF => 'gif',
            IMAGETYPE_BMP => 'bmp',
            default => throw ValidationException::withMessages([$field => 'Choose a JPEG, PNG, WebP, GIF or BMP image.']),
        };

        $contents = $format === 'webp' ? $file->getContent() : self::encode($file, $format, $field);
        if (! Storage::disk($disk)->put($path, $contents)) {
            throw ValidationException::withMessages([$field => 'The image could not be saved. Try uploading it again.']);
        }

        return $path;
    }

    private static function encode(UploadedFile $file, string $format, string $field): string
    {
        $finder = new ExecutableFinder;
        $encoder = $finder->find('magick') ?? $finder->find('convert');
        if ($encoder === null) {
            throw new RuntimeException('The WebP image encoder is unavailable.');
        }

        $process = new Process([
            $encoder,
            '-limit', 'memory', '128MiB',
            '-limit', 'map', '256MiB',
            '-limit', 'disk', '512MiB',
            '-limit', 'thread', '2',
            $format.':'.$file->getPathname(),
            '-auto-orient',
            '-coalesce',
            '+profile', 'exif,iptc,xmp',
            '-define', 'webp:lossless=true',
            '-define', 'webp:exact=true',
            '-define', 'webp:method=6',
            '-quality', '100',
            'webp:-',
        ], timeout: 20);

        try {
            $process->run();
        } catch (ProcessTimedOutException) {
            throw ValidationException::withMessages([$field => 'This image took too long to optimize. Try an image with fewer pixels.']);
        }

        $optimized = $process->getOutput();
        if (! $process->isSuccessful() || substr($optimized, 8, 4) !== 'WEBP') {
            throw ValidationException::withMessages([$field => 'This image could not be converted to WebP. Try uploading another copy.']);
        }

        return $optimized;
    }
}
