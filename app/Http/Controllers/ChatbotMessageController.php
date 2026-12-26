<?php

namespace App\Http\Controllers;

use App\Chatbot\ChatAgent;
use App\Chatbot\ChatMessageAdmission;
use App\Chatbot\ProviderException;
use App\Chatbot\StorefrontChatSession;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Config;

class ChatbotMessageController extends Controller
{
    public function __invoke(Request $request, ChatMessageAdmission $admission, ChatAgent $agent): JsonResponse
    {
        abort_unless($request->isJson(), 415, 'Send chat messages as JSON.');

        $request->validate([
            'session_uuid' => ['required', 'string', 'uuid'],
            'message' => ['required', 'string', 'max:500', 'not_regex:/\x00/'],
        ]);

        $session = StorefrontChatSession::fromRequest($request);
        $sessionId = $session->serverUuid($request->string('session_uuid')->toString());
        $ip = $request->ip() ?? '';
        $ipHash = hash_hmac('sha256', inet_pton($ip) ?: $ip, Config::string('app.key'));

        $admission->reserve($sessionId, $session->customerId, $ipHash);

        try {
            $turn = $agent($sessionId, $request->string('message')->toString(), requireEnabled: true);
        } catch (DomainException|ProviderException) {
            abort(503, 'The chatbot is unavailable right now. Please try again shortly.');
        }

        return response()->json(['reply' => $turn->reply, 'products' => $turn->products], headers: ['Cache-Control' => 'no-store']);
    }
}
