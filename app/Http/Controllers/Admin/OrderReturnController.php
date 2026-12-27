<?php

namespace App\Http\Controllers\Admin;

use App\Constants\OrderReturnAction;
use App\Models\Order;
use App\Orders\OrderReturns;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class OrderReturnController
{
    public function __invoke(Request $request, Order $order, int $orderReturn, OrderReturns $returns): RedirectResponse
    {
        $data = $request->validate([
            'action' => ['required', Rule::enum(OrderReturnAction::class)],
            'customer_message' => ['required_if:action,approve,decline', 'nullable', 'string', 'max:500'],
            'refund_amount' => ['nullable', 'numeric', 'decimal:0,3', 'min:0', 'max:9999999.999'],
            'refund_reference' => ['required_if:action,record-refund', 'nullable', 'string', 'max:120'],
        ]);
        $admin = $request->user('admin');
        $action = OrderReturnAction::from($request->string('action')->toString());

        match ($action) {
            OrderReturnAction::Approve, OrderReturnAction::Decline => $returns->review($order, $orderReturn, $admin, $action === OrderReturnAction::Approve, $data['customer_message']),
            OrderReturnAction::Complete => $returns->finish($order, $orderReturn, $admin, isset($data['refund_amount']) ? (string) $data['refund_amount'] : null, $data['customer_message'] ?? null),
            OrderReturnAction::RecordRefund => $returns->recordRefund($order, $orderReturn, $admin, $data['refund_reference']),
        };

        return back(303)->with('success', match ($action) {
            OrderReturnAction::Approve => 'Return approved.',
            OrderReturnAction::Decline => 'Return declined.',
            OrderReturnAction::Complete => 'Return completed.',
            OrderReturnAction::RecordRefund => 'Refund recorded.',
        });
    }
}
