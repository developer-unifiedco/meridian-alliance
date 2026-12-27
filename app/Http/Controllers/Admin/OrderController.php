<?php

namespace App\Http\Controllers\Admin;

use App\Constants\OrderAction;
use App\Constants\OrderStatus;
use App\Constants\PaymentGateway;
use App\Constants\PaymentMethod;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderReturn;
use App\Notifications\CustomerOrderUpdate;
use App\Orders\OrderInvoice;
use App\Orders\OrderResolution;
use App\Orders\OrderReturns;
use App\Support\OrderNumber;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class OrderController extends Controller
{
    private const array MANAGED_PAYMENT_STATUSES = [
        PaymentStatus::PENDING, PaymentStatus::TEST_PAID, PaymentStatus::REFUNDED, PaymentStatus::TEST_REFUNDED,
        PaymentStatus::PARTIALLY_REFUNDED, PaymentStatus::TEST_PARTIALLY_REFUNDED,
    ];

    public function __construct(private OrderResolution $resolution) {}

    public function index(Request $request, string $queue = 'all'): Response
    {
        $search = trim((string) $request->string('search'));
        $queueStatuses = match ($queue) {
            'approval' => OrderStatus::REVIEW_STATUSES,
            'shipment' => OrderStatus::PENDING_SHIPMENT_STATUSES,
            'in-transit' => [OrderStatus::SHIPPED],
            default => [],
        };
        $status = $queue === 'all' ? $request->input('status') : null;
        $paymentStatus = $request->input('payment_status');

        $orders = Order::query()
            ->with(['user:id,name,email,phone', 'items', 'transactions', 'warehouse:id,name', 'returns.refund'])
            ->when($search !== '', function ($q) use ($search) {
                if (OrderNumber::isSequential($search)) {
                    $number = OrderNumber::current($search);
                    $q->where(fn ($orders) => $orders->where('order_number', $number)
                        ->orWhere(fn ($legacy) => $legacy->where('previous_order_number', strtoupper($search))
                            ->whereNotExists(DB::table('orders')->where('order_number', $number))));

                    return;
                }

                $q->where(function ($inner) use ($search) {
                    $inner->whereLike('order_number', "%{$search}%")
                        ->orWhere('previous_order_number', $search)
                        ->orWhereHas('user', fn ($uq) => $uq->whereLike('name', "%{$search}%")->orWhereLike('email', "%{$search}%"));
                });
            })
            ->when($queueStatuses !== [], fn ($q) => $q->whereIn('status', $queueStatuses))
            ->when($queue === 'returns' && $search === '', fn ($q) => $q->whereHas('returns', fn ($returns) => $returns
                ->whereIn('status', OrderReturn::OPEN)
                ->orWhereHas('refund', fn ($refund) => $refund->whereIn('status', [TransactionStatus::REFUND_PENDING, TransactionStatus::REFUND_FAILED]))))
            ->when($queue === 'returns' && $search !== '', fn ($q) => $q->whereHas('returns'))
            ->when($status !== null && $status !== '', fn ($q) => $q->where('status', (int) $status))
            ->when($paymentStatus !== null && $paymentStatus !== '', fn ($q) => $q->where('payment_status', (int) $paymentStatus))
            ->latest()
            ->orderByDesc('id')
            ->paginate(16)
            ->withQueryString()
            ->through(fn (Order $order) => [
                ...$order->toArray(),
                'status_label' => $order->customerStatusLabel(),
                'items' => $order->items->makeVisible('batch_allocations')->toArray(),
                'tax' => $order->taxDetails(),
                'has_payment_proof' => $order->payment_proof_path !== null,
                'payment_read_only' => $this->paymentIsManaged($order),
                'collects_cash_on_delivery' => $order->payment_method === PaymentMethod::COD && $order->checkout_token !== null
                    && $order->payment_status === PaymentStatus::UNPAID,
                'can_cancel' => OrderResolution::allowed($order),
                'can_fail_delivery' => OrderResolution::canFailDelivery($order),
                'failed_delivery_refund' => OrderResolution::canFailDelivery($order) ? OrderResolution::failedDeliveryRefund($order) : null,
                'can_reject' => $this->canReject($order),
                'refund_mode' => OrderResolution::stripePayment($order) ? 'stripe' : match ($order->payment_status) {
                    PaymentStatus::TEST_PAID => 'demo',
                    PaymentStatus::PAID => 'manual',
                    default => null,
                },
                'refund_amount' => in_array($order->payment_status, [PaymentStatus::TEST_PAID, PaymentStatus::PAID], true)
                    ? OrderResolution::refundAmount($order) : null,
                'refund' => OrderResolution::refundDetails($order->transactions->firstWhere('reference', OrderResolution::refundReference($order))),
                'returns' => $order->returns->map(fn ($return) => [
                    ...OrderReturns::details($return),
                    'selectedRefund' => $return->status === OrderReturn::APPROVED ? OrderReturns::selectedRefund($order, $return) : null,
                ]),
                'return_refund_limit' => OrderReturns::refundLimit($order),
            ]);

        return Inertia::render('admin/orders', [
            'orders' => $orders,
            'queue' => $queue,
            'filters' => [
                'search' => $search,
                'status' => $status !== null ? (string) $status : '',
                'payment_status' => $paymentStatus !== null ? (string) $paymentStatus : '',
            ],
            'orderStatuses' => OrderStatus::labels(),
            'workflow' => [
                'review' => OrderStatus::REVIEW_STATUSES,
                'awaitingShipment' => OrderStatus::PENDING_SHIPMENT_STATUSES,
                'shipment' => [OrderStatus::SHIPPED, OrderStatus::DELIVERED],
                'shipped' => OrderStatus::SHIPPED,
                'managedPaymentStatuses' => self::MANAGED_PAYMENT_STATUSES,
                'managedPaymentMethods' => [PaymentMethod::TEST_CARD, PaymentMethod::ONLINE, PaymentMethod::COMPLIMENTARY],
            ],
            'paymentStatuses' => PaymentStatus::labels(),
            'paymentMethods' => PaymentMethod::labels(),
            'paymentGateways' => PaymentGateway::labels(),
            'transactionStatuses' => TransactionStatus::labels(),
        ]);
    }

    public function downloadPaymentProof(Order $order): StreamedResponse
    {
        $path = $order->payment_proof_path;
        abort_unless($path !== null, 404);
        $disk = $this->proofDiskFor($path);
        abort_unless($disk->exists($path), 404);

        return $disk->download($path, 'payment-proof-'.$order->id.'.'.pathinfo($path, PATHINFO_EXTENSION), [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function update(Request $request, Order $order): RedirectResponse
    {
        $request->validate(['action' => ['required', Rule::enum(OrderAction::class)]]);
        $action = OrderAction::from($request->string('action')->toString());

        $fields = match ($action) {
            OrderAction::Details => $request->validate([
                'notes' => ['nullable', 'string', 'max:2000'],
                ...($this->paymentIsManaged($order) ? [] : [
                    'payment_status' => ['required', 'integer', Rule::in(array_diff(array_keys(PaymentStatus::labels()), self::MANAGED_PAYMENT_STATUSES))],
                    'payment_method' => ['nullable', 'integer', Rule::in(array_diff(array_keys(PaymentMethod::labels()), [PaymentMethod::TEST_CARD, PaymentMethod::ONLINE, PaymentMethod::COMPLIMENTARY]))],
                    'payment_reference' => ['nullable', 'string', 'max:120'],
                    'payment_proof' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:2048'],
                ]),
            ]),
            OrderAction::Shipment => $request->validate([
                'shipping_carrier' => ['required', 'string', 'max:120'],
                'tracking_number' => ['nullable', 'string', 'max:120'],
                'tracking_url' => ['nullable', 'url:http,https', 'max:2048'],
            ]),
            OrderAction::Cancel => $request->validate(['cancellation_reason' => ['required', 'string', 'max:500']]),
            OrderAction::FailDelivery => $request->validate(['delivery_failure_reason' => ['required', 'string', 'max:500']]),
            OrderAction::RecordRefund => $request->validate(['refund_reference' => ['required', 'string', 'max:120']]),
            default => [],
        };

        if ($action === OrderAction::Cancel) {
            $this->resolution->cancel($order, $request->user('admin'), $fields['cancellation_reason']);

            return back(303)->with('success', 'Order cancelled.');
        }

        if ($action === OrderAction::FailDelivery) {
            $this->resolution->failDelivery($order, $request->user('admin'), $fields['delivery_failure_reason']);

            return back(303)->with('success', 'Delivery marked unsuccessful.');
        }

        if ($action === OrderAction::RecordRefund) {
            $this->resolution->recordRefund($order, $request->user('admin'), $fields['refund_reference']);

            return back(303)->with('success', 'Refund recorded.');
        }

        $proof = $fields['payment_proof'] ?? null;
        unset($fields['payment_proof']);

        $proofDisk = config('filesystems.payment_proofs_disk');
        $newProof = null;
        if ($proof instanceof UploadedFile) {
            $newProof = $proof->store('order-payment-proofs', $proofDisk);
            if ($newProof === false) {
                throw ValidationException::withMessages(['payment_proof' => 'The file could not be saved. Choose it again and retry.']);
            }
            $fields['payment_proof_path'] = $newProof;
        }

        try {
            $previousProof = $this->applyAction($order, $action, $fields);
        } catch (Throwable $exception) {
            if ($newProof !== null) {
                Storage::disk($proofDisk)->delete($newProof);
            }
            throw $exception;
        }

        if ($newProof !== null && $order->fresh()?->payment_proof_path !== $newProof) {
            Storage::disk($proofDisk)->delete($newProof);
        }
        if ($previousProof !== null) {
            DB::afterCommit(fn () => $this->proofDiskFor($previousProof)->delete($previousProof));
        }

        return back(303)->with('success', match ($action) {
            OrderAction::Confirm => 'Order confirmed and ready for shipment.',
            OrderAction::Reject => 'Order rejected.',
            OrderAction::Shipment => 'Shipment details saved.',
            OrderAction::OutForDelivery => 'Order marked out for delivery.',
            OrderAction::Deliver => 'Order completed.',
            default => 'Order details saved.',
        });
    }

    private function proofDiskFor(string $path): FilesystemAdapter
    {
        $name = config('filesystems.payment_proofs_disk');
        $disk = Storage::disk($name);

        return $name === 'local' || $disk->exists($path) ? $disk : Storage::disk('local');
    }

    private function paymentIsManaged(Order $order): bool
    {
        return in_array($order->status, [OrderStatus::CANCELLED, OrderStatus::DELIVERY_FAILED], true)
            || in_array($order->payment_method, [PaymentMethod::TEST_CARD, PaymentMethod::ONLINE, PaymentMethod::COMPLIMENTARY], true)
            || ($order->payment_method === PaymentMethod::COD && $order->checkout_token !== null)
            || in_array($order->payment_status, self::MANAGED_PAYMENT_STATUSES, true)
            || $order->loadMissing('returns')->returns->isNotEmpty();
    }

    private function canReject(Order $order): bool
    {
        return OrderStatus::needsReview($order->status)
            && in_array($order->payment_status, [PaymentStatus::UNPAID, PaymentStatus::FAILED], true);
    }

    /** @param array<string, mixed> $fields */
    private function applyAction(Order $order, OrderAction $action, array $fields): ?string
    {
        return DB::transaction(function () use ($order, $action, $fields): ?string {
            $current = Order::query()->lockForUpdate()->findOrFail($order->id);
            $allowed = match ($action) {
                OrderAction::Confirm => OrderStatus::needsReview($current->status),
                OrderAction::Reject => $this->canReject($current),
                OrderAction::Shipment => OrderStatus::awaitsShipment($current->status)
                    || in_array($current->status, [OrderStatus::SHIPPED, OrderStatus::DELIVERED], true),
                OrderAction::OutForDelivery => $current->status === OrderStatus::SHIPPED,
                OrderAction::Deliver => $current->status === OrderStatus::SHIPPED,
                OrderAction::Details => true,
                default => false,
            };
            if (! $allowed) {
                throw ValidationException::withMessages(['action' => 'This action is no longer available. Reopen the order to see its current status.']);
            }

            $updates = match ($action) {
                OrderAction::Confirm => ['status' => OrderStatus::CONFIRMED, 'confirmed_at' => now()],
                OrderAction::Reject => ['status' => OrderStatus::REJECTED],
                OrderAction::Shipment => OrderStatus::awaitsShipment($current->status)
                    ? [...$fields, 'status' => OrderStatus::SHIPPED, 'shipped_at' => now()]
                    : $fields,
                OrderAction::OutForDelivery => ['out_for_delivery_at' => $current->out_for_delivery_at ?? now()],
                OrderAction::Deliver => ['status' => OrderStatus::DELIVERED, 'delivered_at' => now()],
                default => $this->paymentIsManaged($current) ? array_intersect_key($fields, ['notes' => true]) : $fields,
            };

            if ($action === OrderAction::Deliver && $current->payment_method === PaymentMethod::COD
                && $current->checkout_token !== null && $current->payment_status === PaymentStatus::UNPAID) {
                $payment = $current->transactions()->where('gateway', PaymentGateway::COD)->where('status', TransactionStatus::PENDING)->firstOrFail();
                $payment->update(['status' => TransactionStatus::PAID]);
                $updates['payment_status'] = PaymentStatus::PAID;
            }

            if (array_key_exists('payment_method', $updates)
                && ($updates['payment_method'] !== null || $current->payment_method !== null)) {
                $updates['legacy_payment_method'] = null;
            }

            $previousProof = isset($updates['payment_proof_path']) ? $current->payment_proof_path : null;
            $current->update($updates);
            if ($action === OrderAction::Confirm) {
                OrderInvoice::enqueue($current);
            }

            $notification = match (true) {
                $current->wasChanged('out_for_delivery_at') => [
                    'Out for delivery', 'Your order is on its way to your delivery address.',
                ],
                $current->wasChanged('status') => match ($action) {
                    OrderAction::Confirm => ['Order confirmed', 'Your order is being prepared for dispatch.'],
                    OrderAction::Reject => ['Order rejected', 'Your order could not be confirmed.'],
                    OrderAction::Shipment => ['Order dispatched', 'Open your order for delivery details.'],
                    OrderAction::Deliver => ['Order completed', 'Your shipment has been marked as delivered.'],
                    default => null,
                },
                $current->wasChanged(['shipping_carrier', 'tracking_number', 'tracking_url']) => [
                    'Tracking details updated', 'Open your order to see the latest tracking details.',
                ],
                $current->wasChanged('payment_status') => [
                    'Payment status updated', 'Payment status is now '.PaymentStatus::label($current->payment_status).'.',
                ],
                default => null,
            };
            if ($notification !== null) {
                $update = new CustomerOrderUpdate($current, ...$notification);
                $update->dispatch($current->user, push: $action === OrderAction::OutForDelivery || $action === OrderAction::Deliver
                    || ($action === OrderAction::Shipment && $current->wasChanged('status')));
            }

            return $previousProof;
        }, attempts: 3);
    }
}
