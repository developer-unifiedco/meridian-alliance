<?php

namespace App\Http\Controllers\Admin;

use App\Constants\PaymentGateway;
use App\Constants\TransactionStatus;
use App\Http\Controllers\Controller;
use App\Models\Transaction;
use App\Support\OrderNumber;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class TransactionController extends Controller
{
    public function index(Request $request): Response
    {
        $search = Str::substr($request->string('search')->trim()->toString(), 0, 120);
        $status = $request->integer('status');
        $statuses = TransactionStatus::labels();
        $currentNumber = OrderNumber::current($search);
        $reference = Str::startsWith(strtoupper($search), 'TEST-')
            ? 'TEST-'.OrderNumber::current(substr($search, 5))
            : $search;

        $transactions = Transaction::query()
            ->select(['id', 'order_id', 'user_id', 'reference', 'gateway', 'status', 'amount', 'created_at'])
            ->with(['order:id,order_number,currency_code', 'user:id,name'])
            ->when($search !== '', fn ($query) => $query->where(fn ($match) => $match
                ->whereLike('reference', "%{$reference}%")
                ->orWhereHas('order', fn ($order) => $order->whereLike('order_number', "%{$currentNumber}%"))
                ->orWhereHas('user', fn ($user) => $user->whereLike('name', "%{$search}%"))))
            ->when(isset($statuses[$status]), fn ($query) => $query->where('status', $status))
            ->latest()->orderByDesc('id')->paginate(20)->withQueryString()
            ->through(fn (Transaction $transaction) => [
                'id' => $transaction->id,
                'reference' => $transaction->reference,
                'orderNumber' => $transaction->order->order_number,
                'orderUrl' => route('admin.orders.index', ['search' => $transaction->order->order_number], absolute: false),
                'customer' => $transaction->user->name,
                'gateway' => PaymentGateway::label($transaction->gateway),
                'status' => TransactionStatus::label($transaction->status),
                'amount' => $transaction->amount,
                'currency' => $transaction->order->currency_code,
                'createdAt' => $transaction->created_at?->toISOString(),
            ]);

        return Inertia::render('admin/transactions', [
            'transactions' => $transactions,
            'statuses' => $statuses,
            'filters' => ['search' => $search, 'status' => isset($statuses[$status]) ? (string) $status : ''],
        ]);
    }
}
