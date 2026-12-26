<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\SiteSettings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class TaxSettingsController extends Controller
{
    public function edit(Request $request): Response
    {
        abort_unless($request->user('admin')?->is_active, 403);

        return Inertia::render('admin/tax-settings', [
            'registrationConfirmed' => (bool) config('commerce.vat_registration_confirmed'),
            'settings' => array_replace(SiteSettings::query()->useWritePdo()->findOrFail(1)
                ->only(['tax_enabled', 'tax_name', 'tax_purpose', 'tax_rate']),
                config('commerce.vat_registration_confirmed') ? [] : ['tax_enabled' => false]),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);

        $requiredWhenEnabled = Rule::requiredIf($request->boolean('tax_enabled'));
        $settings = $request->validate([
            'tax_enabled' => ['required', 'boolean'],
            'tax_name' => [$requiredWhenEnabled, 'nullable', 'string', 'max:80'],
            'tax_purpose' => [$requiredWhenEnabled, 'nullable', 'string', 'max:240'],
            'tax_rate' => [$requiredWhenEnabled, 'nullable', 'numeric', 'decimal:0,2', 'between:0.01,100'],
        ], [
            'tax_rate.between' => 'Enter a rate between 0.01% and 100%.',
            'tax_rate.decimal' => 'Enter a rate with up to two decimal places.',
        ]);

        if ($settings['tax_enabled'] && ! config('commerce.vat_registration_confirmed')) {
            throw ValidationException::withMessages(['tax_enabled' => 'Confirm Meridian’s VAT registration before enabling VAT.']);
        }

        SiteSettings::query()->useWritePdo()->findOrFail(1)->update($settings);

        return to_route('admin.tax-settings.edit', status: 303);
    }
}
