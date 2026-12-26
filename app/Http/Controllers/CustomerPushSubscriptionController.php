<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;

class CustomerPushSubscriptionController extends PushSubscriptionController
{
    protected function subscriber(Request $request): User
    {
        return $request->user('web');
    }
}
