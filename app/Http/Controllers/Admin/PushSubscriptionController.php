<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\PushSubscriptionController as BaseController;
use App\Models\Admin;
use Illuminate\Http\Request;

class PushSubscriptionController extends BaseController
{
    protected function subscriber(Request $request): Admin
    {
        $admin = $request->user('admin');
        abort_unless($admin instanceof Admin && $admin->is_active, 403);

        return $admin;
    }
}
