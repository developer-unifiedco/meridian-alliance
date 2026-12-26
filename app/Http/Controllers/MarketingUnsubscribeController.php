<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\CustomerProfile;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final class MarketingUnsubscribeController extends Controller
{
    public function __invoke(Request $request, User $customer): Response
    {
        $updated = $request->isMethod('post');
        if ($updated) {
            DB::transaction(function () use ($customer): void {
                $current = User::query()->lockForUpdate()->findOrFail($customer->id);
                CustomerProfile::applyMarketingChoice($current, false);
                $current->save();
            });
        }

        return response()->view('commerce.marketing-unsubscribe', [
            'updated' => $updated,
            'action' => $request->getRequestUri(),
        ], headers: ['Cache-Control' => 'private, no-store', 'Referrer-Policy' => 'no-referrer']);
    }
}
