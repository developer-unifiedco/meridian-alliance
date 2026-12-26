<?php

namespace App\Http\Controllers;

use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class PublicUploadController extends Controller
{
    public function __invoke(string $directory, string $file): BinaryFileResponse|RedirectResponse
    {
        abort_if(str_ends_with($file, '.svg') && $directory !== 'catalogue', 404);

        $headers = ['Cache-Control' => 'public, max-age=300'];
        if ($directory === 'catalogue') {
            $source = File::json(database_path('demo/storefront.json'))['catalogue_media'][$file] ?? null;
            if ($source !== null && File::isFile(public_path($source))) {
                return response()->file(public_path($source), $headers);
            }
        }

        $disk = config('filesystems.public_uploads')['commerce-assets/'.$directory] ?? null;
        abort_if($disk === null, 404);

        return redirect()->away(Storage::disk($disk)->url($file), 302, $headers);
    }
}
