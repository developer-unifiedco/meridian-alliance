<?php

namespace App\Support;

use App\Actions\WebpUpload;
use App\Constants\FileConstants;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

final class RangeShowcase
{
    private const string DIRECTORY = FileConstants::HOMEPAGE_DIRECTORY.'/showcase';

    public static function fromPage(array $settings): array
    {
        return collect($settings['sections'] ?? [])->firstWhere('id', 'range')['showcase'] ?? [];
    }

    public static function validate(array $showcase): array
    {
        $preset = json_decode(file_get_contents(resource_path('commerce/data/range-showcase.json')), true, flags: JSON_THROW_ON_ERROR);
        $chapters = implode(',', array_column($preset['chapters'], 'id'));
        $slides = implode(',', array_keys($preset['slides']));
        $labels = implode(',', array_keys($preset['labels']));
        $translation = ['sometimes', 'array:en,ar'];
        $text = ['nullable', 'string', 'max:200'];
        $link = ['nullable', 'string', 'max:1000', 'regex:~\A(?:/(?!/)|#[a-zA-Z0-9_-]|https://[^/?#\x00-\x20\x7f\\\\])[^\x00-\x20\x7f\\\\]*\z~i'];
        $image = ['nullable', 'string', 'max:180', 'regex:~\A(?:upload:[a-z0-9-]+|/'.self::DIRECTORY.'/[a-zA-Z0-9]{40}\.webp)\z~'];

        $rules = [
            'showcase' => ['array:chapters,slides,labels,browseHref'],
            'showcase.chapters' => ['array:'.$chapters],
            'showcase.chapters.*' => ['array:title,color,brush,navHref'],
            'showcase.chapters.*.title' => $translation,
            'showcase.chapters.*.title.*' => $text,
            'showcase.chapters.*.color' => ['nullable', 'regex:/\A#[0-9a-fA-F]{6}\z/'],
            'showcase.chapters.*.brush' => $image,
            'showcase.chapters.*.navHref' => $link,
            'showcase.slides' => ['array:'.$slides],
            'showcase.slides.*' => ['array:title,subtitle,action,alt,href,pack,tile,pieces'],
            'showcase.slides.*.href' => $link,
            'showcase.slides.*.pack' => $image,
            'showcase.slides.*.tile' => $image,
            'showcase.slides.*.pieces' => ['array:1,2,3,4,5,6,7'],
            'showcase.slides.*.pieces.*' => $image,
            'showcase.labels' => ['array:'.$labels],
            'showcase.labels.*' => $translation,
            'showcase.labels.*.*' => $text,
            'showcase.browseHref' => $link,
        ];

        foreach (['title', 'subtitle', 'action', 'alt'] as $field) {
            $rules['showcase.slides.*.'.$field] = $translation;
            $rules['showcase.slides.*.'.$field.'.*'] = $text;
        }

        return Validator::make(['showcase' => $showcase], $rules, [
            'regex' => 'Use a valid image, color or destination. Links can use a storefront path, section anchor or HTTPS URL.',
        ])->validate()['showcase'];
    }

    public static function storeImages(array $showcase, array $previous, Request $request, array &$created): array
    {
        $existing = self::imagePaths($previous);
        foreach (self::imagePaths($showcase) as $field => $image) {
            if (str_starts_with($image, 'upload:')) {
                $file = $request->file('uploads.'.substr($image, 7));
                if (! $file) {
                    throw ValidationException::withMessages(['showcase.'.$field => 'Choose the showcase image again before publishing.']);
                }
                $created[$image] ??= '/'.FileConstants::HOMEPAGE_DIRECTORY.'/'.WebpUpload::store(
                    $file, 'homepage_images', 'showcase/'.WebpUpload::filename($file), 'showcase.'.$field,
                );
                Arr::set($showcase, $field, $created[$image]);
            } elseif (! in_array($image, $existing, true)) {
                throw ValidationException::withMessages(['showcase.'.$field => 'Upload this showcase image again before publishing.']);
            }
        }

        return $showcase;
    }

    public static function imagePaths(array $showcase): array
    {
        return array_filter(Arr::dot($showcase), fn ($value, $field) => is_string($value) && $value !== ''
            && preg_match('/\A(?:chapters\.[^.]+\.brush|slides\.[^.]+\.(?:pack|tile|pieces\.[1-7]))\z/', $field), ARRAY_FILTER_USE_BOTH);
    }

    public static function deleteImages(array $paths): void
    {
        foreach (array_unique($paths) as $image) {
            if (str_starts_with($image, '/'.self::DIRECTORY.'/')) {
                Storage::disk('homepage_images')->delete('showcase/'.basename($image));
            }
        }
    }
}
