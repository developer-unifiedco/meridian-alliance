<?php

namespace App\Http\Controllers;

use App\Chatbot\StorefrontChatSession;
use App\Models\ChatbotSettings;
use App\Support\ShoppingCountry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StorefrontSessionController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $customer = $request->user('web');

        return response()->json([
            'customer' => $customer ? ['id' => $customer->getAuthIdentifier(), 'name' => $customer->name] : null,
            'shoppingCountry' => ShoppingCountry::fromRequest($request)->toArray(),
            'auth' => [
                'mode' => config('auth.customer_mode'),
                'login' => route('login', absolute: false),
                'logout' => route('logout', absolute: false),
                'google' => GoogleSignInController::configured() ? route('google.redirect', absolute: false) : null,
            ],
            'chatbot' => [
                ...ChatbotSettings::storefrontConfig(),
                'scope' => StorefrontChatSession::fromRequest($request)->storageScope(),
            ],
        ], headers: ['Cache-Control' => 'private, no-store']);
    }
}
