<?php

namespace App\Http\Controllers\Admin;

use App\Actions\CatalogueImage;
use App\Actions\WebpUpload;
use App\Constants\FileConstants;
use App\Http\Controllers\Controller;
use App\Models\MegaMenu;
use App\Support\StorefrontNavigation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class MegaMenuController extends Controller
{
    public function edit(): Response
    {
        $menu = MegaMenu::settings();

        return Inertia::render('admin/mega-menu', [
            'ready' => $menu !== null,
            'enabled' => $menu?->enabled ?? false,
            'tabs' => $menu?->tabs ?? [],
            'catalogueTabs' => StorefrontNavigation::catalogueTabs(),
            'revision' => $menu?->revision ?? 0,
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        if (! MegaMenu::settings()) {
            throw ValidationException::withMessages(['menu' => 'Run the mega menu migration before saving.']);
        }

        $request->validate([
            'enabled' => 'required|boolean',
            'revision' => 'required|integer|min:0',
            'content' => 'required|json|max:1000000',
            'uploads' => 'sometimes|array|max:24',
            'uploads.*' => CatalogueImage::RULES,
        ]);

        $tabs = $this->validateTabs(json_decode($request->input('content'), true), $request->boolean('enabled'));
        $created = [];

        try {
            $unused = DB::transaction(function () use ($request, $tabs, &$created) {
                $menu = MegaMenu::query()->lockForUpdate()->findOrFail(1);
                if ($menu->revision !== $request->integer('revision')) {
                    throw ValidationException::withMessages(['revision' => 'The mega menu changed. Reload this page before saving again.']);
                }

                $previousImages = $this->managedImages($menu->tabs ?? []);
                foreach ($tabs as $index => &$tab) {
                    $path = $tab['promo']['image'] ?? null;
                    if ($path === null) {
                        continue;
                    }
                    if (preg_match('/^upload:([a-z0-9-]+)$/D', $path, $match)) {
                        $file = $request->file('uploads.'.$match[1]);
                        if (! $file) {
                            throw ValidationException::withMessages(["tabs.$index.promo.image" => 'Choose the promo image again.']);
                        }
                        $tab['promo']['image'] = $created[$path] ??= get_file_asset(FileConstants::MEGA_MENU_DIRECTORY.'/'.WebpUpload::store(
                            $file, 'mega_menu_images', WebpUpload::filename($file), "tabs.$index.promo.image",
                        ));
                    } elseif (str_starts_with($path, get_file_asset(FileConstants::MEGA_MENU_DIRECTORY).'/') && ! in_array($path, $previousImages, true)) {
                        throw ValidationException::withMessages(["tabs.$index.promo.image" => 'Upload a promo image or use an existing image URL.']);
                    }
                }
                unset($tab);

                $menu->forceFill([
                    'enabled' => $request->boolean('enabled'),
                    'tabs' => $tabs,
                    'revision' => $menu->revision + 1,
                ])->save();

                return array_diff($previousImages, $this->managedImages($tabs));
            });
        } catch (Throwable $exception) {
            $this->deleteImages($created);
            throw $exception;
        }

        if ($unused) {
            DB::afterCommit(fn () => $this->deleteImages($unused));
        }

        return to_route('admin.mega-menu.edit');
    }

    private function validateTabs(mixed $tabs, bool $enabled): array
    {
        $id = ['required', 'string', 'max:80', 'regex:/^[a-z0-9-]+$/D', 'distinct'];
        $link = ['required', 'string', 'max:1000', $this->validateUrl(...)];
        $optionalLink = ['nullable', 'string', 'max:1000', $this->validateUrl(...)];
        $label = ['required', 'string', 'max:120'];
        $data = Validator::make(['tabs' => $tabs], [
            'tabs' => ['present', 'array', 'list', 'max:24', ...($enabled ? ['min:1'] : [])],
            'tabs.*' => 'required|array:id,label,labelAr,href,overviewLabel,overviewLabelAr,columns,promo,footerText,footerTextAr,footerLink',
            'tabs.*.id' => $id,
            'tabs.*.label' => $label,
            'tabs.*.labelAr' => 'nullable|string|max:120',
            'tabs.*.href' => $optionalLink,
            'tabs.*.overviewLabel' => 'nullable|string|max:120',
            'tabs.*.overviewLabelAr' => 'nullable|string|max:120',
            'tabs.*.columns' => 'present|array|list|max:8',
            'tabs.*.columns.*' => 'required|array:id,title,titleAr,links',
            'tabs.*.columns.*.id' => $id,
            'tabs.*.columns.*.title' => $label,
            'tabs.*.columns.*.titleAr' => 'nullable|string|max:120',
            'tabs.*.columns.*.links' => 'required|array|list|max:24',
            'tabs.*.columns.*.links.*' => 'required|array:id,label,labelAr,href',
            'tabs.*.columns.*.links.*.id' => $id,
            'tabs.*.columns.*.links.*.label' => $label,
            'tabs.*.columns.*.links.*.labelAr' => 'nullable|string|max:120',
            'tabs.*.columns.*.links.*.href' => $link,
            'tabs.*.promo' => 'nullable|array:title,titleAr,action,actionAr,href,image',
            'tabs.*.promo.title' => 'required_with:tabs.*.promo|string|max:120',
            'tabs.*.promo.titleAr' => 'nullable|string|max:120',
            'tabs.*.promo.action' => 'nullable|string|max:120',
            'tabs.*.promo.actionAr' => 'nullable|string|max:120',
            'tabs.*.promo.href' => ['required_with:tabs.*.promo', 'string', 'max:1000', $this->validateUrl(...)],
            'tabs.*.promo.image' => ['required_with:tabs.*.promo', 'string', 'max:1000', $this->validateImage(...)],
            'tabs.*.footerText' => 'nullable|string|max:180',
            'tabs.*.footerTextAr' => 'nullable|string|max:180',
            'tabs.*.footerLink' => 'nullable|array:label,labelAr,href',
            'tabs.*.footerLink.label' => 'required_with:tabs.*.footerLink|string|max:120',
            'tabs.*.footerLink.labelAr' => 'nullable|string|max:120',
            'tabs.*.footerLink.href' => ['required_with:tabs.*.footerLink', 'string', 'max:1000', $this->validateUrl(...)],
        ], ['tabs.min' => 'Add at least one tab to enable the custom mega menu.'])->validate();

        foreach ($data['tabs'] as $index => &$tab) {
            $tab['href'] = trim($tab['href'] ?? '');
            $tab['overviewLabel'] = trim($tab['overviewLabel'] ?? '');
            $tab['footerText'] = trim($tab['footerText'] ?? '');
            $tab['promo'] ??= null;
            $tab['footerLink'] ??= null;
            if ($tab['href'] === '' && ! $tab['columns'] && ! $tab['promo'] && ! $tab['footerLink']) {
                throw ValidationException::withMessages(["tabs.$index.href" => 'Give '.$tab['label'].' a destination or add dropdown content.']);
            }
            if ($tab['overviewLabel'] !== '' && $tab['href'] === '') {
                throw ValidationException::withMessages(["tabs.$index.href" => 'Enter a destination for the overview link.']);
            }
        }
        unset($tab);

        return $data['tabs'];
    }

    private function validateUrl(string $attribute, mixed $value, callable $fail): void
    {
        if (! is_string($value)) {
            return;
        }

        if (preg_match('/[\x00-\x20\x7f]/', $value) || str_contains($value, '\\')
            || ! preg_match('~^(?:/(?!/)|#[a-z0-9_-]|https?://[^/?#]+)~i', $value)) {
            $fail('Use a storefront path, a section anchor or a full web URL.');
        }
    }

    private function validateImage(string $attribute, mixed $value, callable $fail): void
    {
        if (! is_string($value)) {
            return;
        }

        if (! preg_match('~^(?:upload:[a-z0-9-]+|/commerce-assets/[^\s]+|https://[^/\s]+/[^\s]+)$~iD', $value)
            || str_contains(rawurldecode($value), '..') || str_contains($value, '\\')) {
            $fail('Upload a photo or enter an /commerce-assets/ path or HTTPS image URL.');
        }
    }

    private function managedImages(array $tabs): array
    {
        return array_values(array_unique(array_filter(array_map(
            fn (array $tab) => $tab['promo']['image'] ?? '',
            $tabs,
        ), fn (string $path) => str_starts_with($path, get_file_asset(FileConstants::MEGA_MENU_DIRECTORY).'/'))));
    }

    private function deleteImages(array $paths): void
    {
        if ($paths) {
            Storage::disk('mega_menu_images')->delete(array_map('basename', $paths));
        }
    }
}
