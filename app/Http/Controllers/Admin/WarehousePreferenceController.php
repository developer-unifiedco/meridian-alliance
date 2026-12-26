<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Models\Warehouse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Uri;
use Illuminate\Validation\ValidationException;

class WarehousePreferenceController extends Controller
{
    public function __invoke(Request $request): RedirectResponse
    {
        $admin = $request->user('admin');
        abort_unless($admin instanceof Admin && $admin->is_active, 403);

        $request->validate(['warehouse_id' => ['required', 'integer']]);
        $warehouse = Warehouse::query()->find($request->integer('warehouse_id'));
        if ($warehouse === null) {
            throw ValidationException::withMessages(['warehouse_id' => 'Choose an available warehouse.']);
        }

        $admin->preferred_warehouse_id = $warehouse->id;
        $admin->save();

        $dashboard = route('admin.dashboard');
        $previous = Uri::of(url()->previous($dashboard));
        if ($previous->origin() !== Uri::of($dashboard)->origin()
            || ! Str::is(['admin', 'admin/*'], $previous->path())) {
            return redirect()->to($dashboard, 303);
        }

        if ($previous->path() === 'admin/inventory') {
            $previous = $previous->withoutQuery(['warehouse', 'stocks_page', 'batches_page']);
        } elseif ($previous->path() === 'admin/offers') {
            $previous = $previous->withoutQuery(['country', 'codes_page', 'offers_page']);
        } elseif (Str::is(['admin/checkout-settings', 'admin/delivery-settings', 'admin/reports'], $previous->path())) {
            $previous = $previous->withoutQuery('country');
        } elseif (Str::is('admin/products/*', $previous->path())) {
            $previous = $previous->withoutQuery(['warehouse', 'page', 'country']);
        }

        return redirect()->to((string) $previous, 303);
    }
}
