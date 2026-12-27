import { formatMoney } from '@/lib/money';
import {
    ChoiceDropdown,
    choicesFromLabels,
} from '@/components/choice-dropdown';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@ui-sdk/react/dialog';
import {
    Field,
    FieldDescription,
    FieldError,
    FieldLabel,
} from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Textarea } from '@ui-sdk/react/textarea';
import { Eye, Search, ShoppingBag, X } from 'lucide-react';
import {
    useId,
    useRef,
    useState,
    type ComponentProps,
    type FormEvent,
} from 'react';
import { toast } from 'sonner';
import { OrderAddress } from '@/components/order-address';
import { AdminOrderAmount } from '@/components/admin/order-amount';
import { OrderTotals, type OrderTax } from '@/components/order-totals';
import { AdminOrderReturns } from '@/components/admin/order-returns';
import type { OrderReturn } from '@/components/order-return-details';
import { useOrderUpdates } from '@/hooks/use-order-updates';

type OrderItem = {
    id: number;
    product_name: string;
    variant_name: string;
    sku: string;
    unit_price: string;
    quantity: number;
    total_price: string;
    batch_allocations:
        | {
              batch_id: number;
              batch_number?: string;
              quantity: number;
              expires_at: string | null;
          }[]
        | null;
};

type TransactionRow = {
    id: number;
    reference: string;
    gateway: number;
    status: number;
    amount: string;
};

type OrderRow = {
    id: number;
    order_number: string;
    status: number;
    status_label: string;
    payment_status: number;
    payment_read_only: boolean;
    can_cancel: boolean;
    can_fail_delivery: boolean;
    delivery_failure_reason: string | null;
    delivery_failed_at: string | null;
    out_for_delivery_at: string | null;
    failed_delivery_refund: {
        amount: string;
        deliveryChargeExcluded: string;
    } | null;
    can_reject: boolean;
    returns: OrderReturn[];
    cancellation_reason: string | null;
    refund_mode: 'stripe' | 'demo' | 'manual' | null;
    refund_amount: string | null;
    refund: {
        status: string;
        amount: string;
        reference: string;
        pending: boolean;
        automatic: boolean;
        deliveryChargeExcluded: string | null;
    } | null;
    subtotal: string;
    discount_amount: string;
    discount_code: string | null;
    collects_cash_on_delivery: boolean;
    shipping_amount: string;
    tax: OrderTax | null;
    free_delivery_threshold: string | null;
    total_amount: string;
    currency_code: string;
    notes: string | null;
    created_at: string;
    shipping_address: ComponentProps<typeof OrderAddress>['address'];
    payment_method: number | null;
    legacy_payment_method: string | null;
    payment_reference: string | null;
    has_payment_proof: boolean;
    shipping_carrier: string | null;
    tracking_number: string | null;
    tracking_url: string | null;
    user?: {
        id: number;
        name: string;
        email: string;
        phone: string | null;
    } | null;
    items: OrderItem[];
    warehouse: { name: string } | null;
    transactions: TransactionRow[];
};

type Props = {
    queue: 'all' | 'approval' | 'shipment' | 'in-transit' | 'returns';
    orders: {
        data: OrderRow[];
        links: { url: string | null; label: string; active: boolean }[];
        total: number;
    };
    filters: {
        search: string;
        status: string;
        payment_status: string;
    };
    orderStatuses: Record<number, string>;
    paymentStatuses: Record<number, string>;
    paymentMethods: Record<number, string>;
    paymentGateways: Record<number, string>;
    transactionStatuses: Record<number, string>;
    workflow: {
        review: number[];
        awaitingShipment: number[];
        shipment: number[];
        shipped: number;
        managedPaymentStatuses: number[];
        managedPaymentMethods: number[];
    };
};

const queues = {
    all: { title: 'Orders', href: '/admin/orders', empty: 'No orders yet.' },
    approval: {
        title: 'Awaiting approval',
        href: '/admin/orders/awaiting-approval',
        empty: 'No orders are awaiting approval.',
    },
    shipment: {
        title: 'Pending shipment',
        href: '/admin/orders/pending-shipment',
        empty: 'No orders are pending shipment.',
    },
    'in-transit': {
        title: 'In transit',
        href: '/admin/orders/in-transit',
        empty: 'No orders are in transit.',
    },
    returns: {
        title: 'Returns',
        href: '/admin/orders/returns',
        empty: 'No returns match this view.',
    },
};

export default function AdminOrders(props: Props) {
    return <OrderQueue key={props.queue} {...props} />;
}

function OrderQueue({
    queue,
    orders,
    filters,
    orderStatuses,
    paymentStatuses,
    paymentMethods,
    paymentGateways,
    transactionStatuses,
    workflow,
}: Props) {
    useOrderUpdates('orders');
    const { title, href, empty } = queues[queue];
    const [search, setSearch] = useState(filters.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status ?? '');
    const [paymentFilter, setPaymentFilter] = useState(
        filters.payment_status ?? '',
    );

    const applyFilters = (e?: FormEvent) => {
        e?.preventDefault();
        router.get(
            href,
            {
                search,
                status: statusFilter,
                payment_status: paymentFilter,
            },
            { preserveState: true, replace: true },
        );
    };

    return (
        <>
            <Head title={title} />

            <div className="flex min-h-full flex-col gap-4">
                <section className="admin-glass-card flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                        <h1
                            id="orders-heading"
                            tabIndex={-1}
                            className="text-[18px] font-medium text-admin-ink"
                        >
                            {title}
                        </h1>
                        <p className="mt-0.5 text-[13px] text-admin-muted">
                            {orders.total}{' '}
                            {orders.total === 1 ? 'order' : 'orders'}
                        </p>
                    </div>

                    <form
                        onSubmit={applyFilters}
                        className="flex flex-wrap items-center gap-2"
                    >
                        <div className="admin-glass-input focus-field flex h-9 w-48 items-center gap-2 rounded-full px-3">
                            <Search
                                aria-hidden="true"
                                className="size-3.5 shrink-0 text-admin-subtle"
                            />
                            <Input
                                type="search"
                                name="search"
                                aria-label="Search orders"
                                value={search}
                                onValueChange={setSearch}
                                placeholder="Order # or customer…"
                                className="w-full bg-transparent text-xs outline-none placeholder:text-admin-subtle"
                            />
                        </div>

                        {queue === 'all' && (
                            <ChoiceDropdown
                                value={statusFilter}
                                onChange={setStatusFilter}
                                className="admin-glass-input h-9 rounded-full px-3 text-xs"
                                label="Filter by order status"
                                id="choice-filter-by-order-status"
                                options={[
                                    { value: '', label: 'All order statuses' },
                                    ...choicesFromLabels(orderStatuses),
                                ]}
                            />
                        )}

                        <ChoiceDropdown
                            value={paymentFilter}
                            onChange={(value) => setPaymentFilter(value)}
                            className="admin-glass-input h-9 rounded-full px-3 text-xs"
                            label="Filter by payment status"
                            id="choice-filter-by-payment-status"
                            options={[
                                { value: '', label: 'All payment statuses' },
                                ...choicesFromLabels(paymentStatuses),
                            ]}
                        />

                        <button
                            type="submit"
                            className="admin-glass-pill h-9 cursor-pointer rounded-full px-3.5 text-xs font-medium"
                        >
                            Filter
                        </button>
                    </form>
                </section>

                <section className="admin-glass-card flex-1 overflow-x-auto p-4">
                    {orders.data.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center text-admin-muted">
                            <ShoppingBag
                                aria-hidden="true"
                                className="mb-2 size-8 opacity-60"
                            />
                            <p className="text-sm">
                                {filters.search ||
                                filters.status ||
                                filters.payment_status
                                    ? 'No orders match these filters.'
                                    : empty}
                            </p>
                        </div>
                    ) : (
                        <table className="w-full min-w-[700px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-admin-line text-xs text-admin-subtle">
                                    <th className="pb-3 font-medium">
                                        Order #
                                    </th>
                                    <th className="pb-3 font-medium">
                                        Customer
                                    </th>
                                    <th className="pb-3 font-medium">Total</th>
                                    <th className="pb-3 font-medium">
                                        Order Status
                                    </th>
                                    <th className="pb-3 font-medium">
                                        Payment
                                    </th>
                                    <th className="pb-3 text-right font-medium">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-admin-line">
                                {orders.data.map((o) => (
                                    <tr
                                        key={o.id}
                                        className="transition-colors hover:bg-admin-ink/[0.04]"
                                    >
                                        <td className="py-3 font-medium text-admin-ink">
                                            {o.order_number}
                                        </td>
                                        <td className="py-3">
                                            <div className="text-admin-ink">
                                                {o.user?.name ?? 'Customer'}
                                            </div>
                                            <div className="text-xs text-admin-subtle">
                                                {o.user?.email}
                                            </div>
                                        </td>
                                        <td className="max-w-44 py-3 pr-2 font-semibold text-admin-ink">
                                            <AdminOrderAmount
                                                total={o.total_amount}
                                                currency={o.currency_code}
                                                tax={o.tax}
                                            />
                                        </td>
                                        <td className="py-3">
                                            <span className="rounded-full bg-admin-selected px-2.5 py-0.5 text-xs font-medium text-admin-on-selected">
                                                {o.status_label}
                                            </span>
                                        </td>
                                        <td className="py-3">
                                            <span className="rounded-full px-2.5 py-0.5 text-xs font-medium text-admin-muted">
                                                {paymentStatuses[
                                                    o.payment_status
                                                ] ?? 'Unpaid'}
                                            </span>
                                        </td>
                                        <td className="py-3 text-right">
                                            <ManageOrder
                                                order={o}
                                                workflow={workflow}
                                                paymentStatuses={
                                                    paymentStatuses
                                                }
                                                paymentMethods={paymentMethods}
                                                paymentGateways={
                                                    paymentGateways
                                                }
                                                transactionStatuses={
                                                    transactionStatuses
                                                }
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    {orders.links.length > 3 && (
                        <div className="mt-4 flex flex-wrap justify-end gap-1.5">
                            {orders.links
                                .filter((link) => link.url)
                                .map((link) => (
                                    <Link
                                        key={link.label}
                                        href={link.url!}
                                        aria-current={
                                            link.active ? 'page' : undefined
                                        }
                                        preserveScroll
                                        className={`rounded-full px-3 py-1.5 text-xs ${
                                            link.active
                                                ? 'bg-admin-accent font-medium text-admin-on-accent'
                                                : 'admin-glass-pill text-admin-muted'
                                        }`}
                                    >
                                        {link.label.replace(
                                            /&laquo; | &raquo;/g,
                                            '',
                                        )}
                                    </Link>
                                ))}
                        </div>
                    )}
                </section>
            </div>
        </>
    );
}

const actionClass =
    'min-h-11 cursor-pointer rounded-xl px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-60';
const primaryClass = `admin-btn-primary enabled:hover:brightness-95 ${actionClass}`;
const secondaryClass = `admin-glass-pill text-admin-ink ${actionClass}`;
const inputClass =
    'admin-glass-input min-h-11 w-full rounded-xl px-3 py-2 text-sm';
const sectionClass = 'admin-modal-section space-y-3 p-4';

type ManageOrderProps = Pick<
    Props,
    | 'workflow'
    | 'paymentStatuses'
    | 'paymentMethods'
    | 'paymentGateways'
    | 'transactionStatuses'
> & { order: OrderRow };

function ManageOrder(props: ManageOrderProps) {
    return (
        <Dialog closeOnOutsidePress={false}>
            <DialogTrigger
                aria-label={`Manage order ${props.order.order_number}`}
                className="admin-glass-pill inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs text-admin-ink"
            >
                <Eye aria-hidden="true" className="size-3.5" />
                Manage
            </DialogTrigger>
            <DialogBackdrop className="admin-modal-backdrop motion-reduce:animate-none" />
            <DialogContent
                initialFocus="content"
                className="admin-order-dialog admin-glass-dialog fixed inset-0 z-[61] m-auto flex h-fit max-h-[88dvh] w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden text-left motion-reduce:animate-none"
            >
                <OrderEditor {...props} />
            </DialogContent>
        </Dialog>
    );
}

const shippingFields = [
    {
        name: 'shipping_carrier',
        label: 'Carrier or delivery team',
        maxLength: 120,
    },
    {
        name: 'tracking_number',
        label: 'Tracking ID (optional)',
        maxLength: 120,
    },
    {
        name: 'tracking_url',
        label: 'Tracking link (optional)',
        type: 'url',
        maxLength: 2048,
    },
] as const;

type EditableOrderFields = {
    payment_status: number;
    payment_method: number | '';
    payment_reference: string;
    notes: string;
    shipping_carrier: string;
    tracking_number: string;
    tracking_url: string;
};

const paymentFields = [
    'payment_status',
    'payment_method',
    'payment_reference',
    'notes',
] as const;
const messages = {
    confirm: 'Order confirmed and ready for shipment.',
    reject: 'Order rejected.',
    details: 'Order details saved.',
    shipment: 'Shipment details saved.',
    'out-for-delivery': 'Order marked out for delivery.',
    deliver: 'Order completed.',
    cancel: 'Order cancelled.',
    'fail-delivery': 'Delivery marked unsuccessful.',
    'record-refund': 'Refund recorded.',
};

function OrderEditor({
    order,
    workflow,
    paymentStatuses,
    paymentMethods,
    paymentGateways,
    transactionStatuses,
}: ManageOrderProps) {
    const paymentStatusId = useId();
    const paymentMethodId = useId();
    const title = useRef<HTMLHeadingElement>(null);
    const proofInput = useRef<HTMLInputElement>(null);
    const scrollArea = useRef<HTMLDivElement>(null);
    const confirmRejection = useRef<HTMLButtonElement>(null);
    const rejectTrigger = useRef<HTMLButtonElement>(null);
    const resolutionInput = useRef<HTMLTextAreaElement>(null);
    const resolutionTrigger = useRef<HTMLButtonElement>(null);
    const [resolving, setResolving] = useState(false);
    const [rejecting, setRejecting] = useState(false);
    const [pending, setPending] = useState<keyof typeof messages | null>(null);
    const form = useForm({
        action: '',
        cancellation_reason: '',
        delivery_failure_reason: '',
        refund_reference: '',
        payment_proof: null as File | null,
        ...({} as Partial<EditableOrderFields>),
    });
    const saved: EditableOrderFields = {
        payment_status: order.payment_status,
        payment_method: order.payment_method ?? '',
        payment_reference: order.payment_reference ?? '',
        notes: order.notes ?? '',
        shipping_carrier: order.shipping_carrier ?? '',
        tracking_number: order.tracking_number ?? '',
        tracking_url: order.tracking_url ?? '',
    };
    const fields: EditableOrderFields = { ...saved, ...form.data };

    function editField<K extends keyof EditableOrderFields>(
        name: K,
        value: EditableOrderFields[K],
    ) {
        form.setData((draft) => {
            if (value !== saved[name]) return { ...draft, [name]: value };

            const remaining = { ...draft };
            delete remaining[name];
            return remaining;
        });
    }

    const needsReview = workflow.review.includes(order.status);
    const awaitsShipment = workflow.awaitingShipment.includes(order.status);
    const hasShipment = workflow.shipment.includes(order.status);
    const failedDelivery = order.can_fail_delivery;
    const resolutionAction = failedDelivery ? 'fail-delivery' : 'cancel';
    const resolutionLabel = failedDelivery
        ? 'Mark delivery unsuccessful'
        : 'Cancel order';
    const reasonField = failedDelivery
        ? 'delivery_failure_reason'
        : 'cancellation_reason';
    const resolutionReason =
        order.delivery_failure_reason ?? order.cancellation_reason;
    const refundAmount = failedDelivery
        ? order.failed_delivery_refund?.amount
        : order.refund_amount;
    const hasRefund = Boolean(order.refund_mode && Number(refundAmount) > 0);

    function save(action: keyof typeof messages) {
        if (form.processing) return;
        const submitted = form.data;
        const uploadingProof =
            action === 'details' && submitted.payment_proof !== null;
        setPending(action);
        form.clearErrors();
        form.transform(
            ({
                cancellation_reason,
                delivery_failure_reason,
                refund_reference,
                payment_proof,
            }) => {
                if (action === 'cancel') return { action, cancellation_reason };
                if (action === 'fail-delivery')
                    return { action, delivery_failure_reason };
                if (action === 'record-refund')
                    return { action, refund_reference };
                if (action === 'details' && order.payment_read_only)
                    return { action, notes: fields.notes };
                if (action === 'details')
                    return {
                        action,
                        payment_status: fields.payment_status,
                        payment_method: fields.payment_method,
                        payment_reference: fields.payment_reference,
                        payment_proof,
                        ...(uploadingProof ? { _method: 'PUT' } : {}),
                        notes: fields.notes,
                    };
                if (action === 'shipment')
                    return {
                        action,
                        shipping_carrier: fields.shipping_carrier,
                        tracking_number: fields.tracking_number,
                        tracking_url: fields.tracking_url,
                    };
                return { action };
            },
        );
        form.submit(
            uploadingProof ? 'post' : 'put',
            `/admin/orders/${order.id}`,
            {
                preserveScroll: true,
                onSuccess: () => {
                    if (action === 'details' || action === 'shipment') {
                        const savedFields =
                            action === 'shipment'
                                ? shippingFields.map(({ name }) => name)
                                : order.payment_read_only
                                  ? (['notes'] as const)
                                  : paymentFields;
                        form.setData((draft) => {
                            const remaining = { ...draft };
                            for (const name of savedFields) {
                                if (draft[name] === submitted[name]) {
                                    delete remaining[name];
                                }
                            }
                            return remaining;
                        });
                    }
                    if (uploadingProof) {
                        form.setData('payment_proof', null);
                        if (proofInput.current) proofInput.current.value = '';
                    }
                    setRejecting(false);
                    setResolving(false);
                    toast.success(messages[action]);
                    if (
                        action === 'confirm' ||
                        action === 'reject' ||
                        action === 'deliver' ||
                        action === 'out-for-delivery' ||
                        action === 'shipment' ||
                        action === 'cancel' ||
                        action === 'fail-delivery' ||
                        action === 'record-refund'
                    ) {
                        requestAnimationFrame(() => {
                            if (
                                action === 'cancel' ||
                                action === 'fail-delivery' ||
                                action === 'record-refund'
                            ) {
                                scrollArea.current
                                    ?.querySelector<HTMLElement>(
                                        '[data-order-resolution]',
                                    )
                                    ?.scrollIntoView({ block: 'nearest' });
                            }
                            (
                                title.current ??
                                document.getElementById('orders-heading')
                            )?.focus({
                                preventScroll: true,
                            });
                        });
                    }
                },
                onError: () =>
                    requestAnimationFrame(() => {
                        scrollArea.current
                            ?.querySelector<HTMLElement>(
                                '[aria-invalid="true"], [data-order-error]',
                            )
                            ?.focus();
                    }),
                onFinish: () => setPending(null),
            },
        );
    }

    function toggleRejection(next: boolean) {
        setRejecting(next);
        requestAnimationFrame(() =>
            (next ? confirmRejection.current : rejectTrigger.current)?.focus(),
        );
    }

    function toggleResolution(next: boolean) {
        setResolving(next);
        form.clearErrors(reasonField);
        requestAnimationFrame(() =>
            (next
                ? resolutionInput.current
                : resolutionTrigger.current
            )?.focus(),
        );
    }

    const field = (
        {
            name,
            label,
            maxLength,
            type,
        }: {
            name: (typeof shippingFields)[number]['name'] | 'payment_reference';
            label: string;
            maxLength: number;
            type?: 'url';
        },
        required = false,
    ) => (
        <Field
            key={name}
            name={name}
            invalid={Boolean(form.errors[name])}
            className={name === 'tracking_url' ? 'sm:col-span-2' : undefined}
        >
            <FieldLabel className="mb-1 block text-sm font-medium">
                {label}
            </FieldLabel>
            <Input
                className={inputClass}
                type={type}
                autoComplete="off"
                maxLength={maxLength}
                required={required}
                value={fields[name]}
                onValueChange={(value) => editField(name, value)}
            />
            {form.errors[name] && (
                <FieldError
                    match
                    className="mt-1 block text-xs text-admin-danger"
                >
                    {form.errors[name]}
                </FieldError>
            )}
        </Field>
    );

    return (
        <>
            <header className="admin-dialog-head flex shrink-0 items-start justify-between gap-3 border-b border-admin-line p-4 sm:p-5">
                <div className="min-w-0">
                    <DialogTitle
                        ref={title}
                        tabIndex={-1}
                        className="text-lg font-semibold wrap-anywhere"
                    >
                        {order.order_number}
                    </DialogTitle>
                    <DialogDescription className="mt-1 text-sm wrap-anywhere text-admin-muted">
                        {order.user?.name ?? 'Customer'}
                        {order.user?.email ? ` · ${order.user.email}` : ''}
                    </DialogDescription>
                    <span
                        className="mt-2 inline-flex rounded-full bg-admin-selected px-2.5 py-1 text-xs font-semibold text-admin-on-selected"
                        role="status"
                    >
                        {order.status_label}
                    </span>
                </div>
                <DialogClose
                    aria-label="Close order"
                    className="admin-dialog-close admin-glass-pill"
                >
                    <X aria-hidden="true" className="size-4" />
                </DialogClose>
            </header>

            <div
                ref={scrollArea}
                className="admin-order-body grid min-h-0 gap-4 overflow-y-auto overscroll-contain p-4 sm:p-5"
            >
                {form.errors.action && (
                    <p
                        role="alert"
                        tabIndex={-1}
                        data-order-error
                        className="text-sm text-admin-danger"
                    >
                        {form.errors.action}
                    </p>
                )}
                <AdminOrderReturns
                    order={order.id}
                    returns={order.returns}
                    currency={order.currency_code}
                />
                <div className="admin-order-summary-grid grid gap-4 sm:grid-cols-2">
                    <section className={sectionClass}>
                        <h3 className="text-sm font-semibold">
                            Delivery address
                        </h3>
                        <div className="text-sm text-admin-muted">
                            <OrderAddress address={order.shipping_address} />
                            {order.warehouse && (
                                <p className="mt-2 font-medium">
                                    {order.warehouse.name}
                                </p>
                            )}
                        </div>
                    </section>
                    <section className={sectionClass}>
                        <h3 className="text-sm font-semibold">Order summary</h3>
                        <ul className="space-y-2">
                            {order.items.map((item) => (
                                <li
                                    key={item.id}
                                    className="flex justify-between gap-3 text-sm text-admin-muted"
                                >
                                    <div className="min-w-0 wrap-anywhere">
                                        {item.product_name} ({item.variant_name}
                                        ) × {item.quantity}
                                        {Boolean(
                                            item.batch_allocations?.length,
                                        ) && (
                                            <ul className="mt-1 space-y-0.5 text-xs text-admin-muted">
                                                {item.batch_allocations?.map(
                                                    (batch) => (
                                                        <li
                                                            key={batch.batch_id}
                                                        >
                                                            Batch{' '}
                                                            {batch.batch_number ??
                                                                '#' +
                                                                    batch.batch_id}{' '}
                                                            · {batch.quantity}{' '}
                                                            units
                                                            {batch.expires_at &&
                                                                ' · Expires ' +
                                                                    batch.expires_at}
                                                        </li>
                                                    ),
                                                )}
                                            </ul>
                                        )}
                                    </div>
                                    <span className="shrink-0 tabular-nums">
                                        {formatMoney(
                                            item.total_price,
                                            undefined,
                                            order.currency_code,
                                        )}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        <OrderTotals
                            subtotal={order.subtotal}
                            discountAmount={order.discount_amount}
                            discountCode={order.discount_code}
                            delivery={order.shipping_amount}
                            currency={order.currency_code}
                            precision={2}
                            deliveryArea={order.shipping_address.delivery_area}
                            tax={order.tax}
                            total={order.total_amount}
                            freeDeliveryThreshold={
                                order.free_delivery_threshold
                            }
                            className="border-t border-admin-line pt-2"
                        />
                    </section>
                </div>

                {needsReview && (
                    <section className={sectionClass}>
                        <h3 className="text-sm font-semibold">Review order</h3>
                        {rejecting && order.can_reject ? (
                            <>
                                <p className="text-sm text-admin-muted">
                                    Reject this order? The customer will see
                                    Rejected in My Orders.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        type="button"
                                        ref={confirmRejection}
                                        onClick={() => save('reject')}
                                        disabled={form.processing}
                                        className={primaryClass}
                                        data-agent-confirm="Rejects the customer’s order"
                                    >
                                        {pending === 'reject'
                                            ? 'Rejecting…'
                                            : 'Confirm rejection'}
                                    </Button>
                                    <Button
                                        type="button"
                                        onClick={() => toggleRejection(false)}
                                        disabled={form.processing}
                                        className={secondaryClass}
                                    >
                                        Keep reviewing
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    onClick={() => save('confirm')}
                                    disabled={form.processing}
                                    className={primaryClass}
                                    data-agent-confirm="Confirms the customer’s order"
                                >
                                    {pending === 'confirm'
                                        ? 'Confirming…'
                                        : 'Confirm order'}
                                </Button>
                                {order.can_reject && (
                                    <Button
                                        type="button"
                                        ref={rejectTrigger}
                                        onClick={() => toggleRejection(true)}
                                        disabled={form.processing}
                                        className={secondaryClass}
                                    >
                                        Reject order
                                    </Button>
                                )}
                            </div>
                        )}
                    </section>
                )}

                {(awaitsShipment || hasShipment) && (
                    <form
                        className={sectionClass}
                        onSubmit={(event) => {
                            event.preventDefault();
                            save('shipment');
                        }}
                    >
                        <h3 className="text-sm font-semibold">Shipment</h3>
                        <div className="grid gap-3 sm:grid-cols-2">
                            {shippingFields.map((item) =>
                                field(item, item.name === 'shipping_carrier'),
                            )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                type="submit"
                                className={primaryClass}
                                disabled={form.processing}
                            >
                                {pending === 'shipment'
                                    ? 'Saving shipment…'
                                    : awaitsShipment
                                      ? 'Mark as dispatched'
                                      : 'Update tracking'}
                            </Button>
                            {order.status === workflow.shipped && !order.out_for_delivery_at && (
                                <Button
                                    type="button"
                                    onClick={() => save('out-for-delivery')}
                                    className={secondaryClass}
                                    disabled={form.processing}
                                >
                                    {pending === 'out-for-delivery'
                                        ? 'Saving…'
                                        : 'Mark out for delivery'}
                                </Button>
                            )}
                            {order.out_for_delivery_at && order.status === workflow.shipped && (
                                <span className="inline-flex min-h-11 items-center text-sm font-medium">
                                    Out for delivery
                                </span>
                            )}
                            {order.status === workflow.shipped && (
                                <Button
                                    type="button"
                                    onClick={() => save('deliver')}
                                    className={secondaryClass}
                                    disabled={form.processing}
                                >
                                    {pending === 'deliver'
                                        ? 'Saving…'
                                        : order.collects_cash_on_delivery
                                          ? 'Complete delivery & record cash'
                                          : 'Mark as completed'}
                                </Button>
                            )}
                        </div>
                    </form>
                )}

                {(order.can_cancel || order.can_fail_delivery) && (
                    <section className={sectionClass}>
                        {resolving ? (
                            <form
                                className="space-y-3"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    save(resolutionAction);
                                }}
                            >
                                <h3 className="text-sm font-semibold">
                                    {resolutionLabel}
                                </h3>
                                <Field
                                    name={reasonField}
                                    invalid={Boolean(form.errors[reasonField])}
                                >
                                    <FieldLabel className="mb-1 block text-sm font-medium">
                                        {failedDelivery
                                            ? 'Reason for unsuccessful delivery'
                                            : 'Reason for cancellation'}
                                    </FieldLabel>
                                    <Textarea
                                        ref={resolutionInput}
                                        className={inputClass}
                                        value={form.data[reasonField]}
                                        onValueChange={(value) => {
                                            form.setData(reasonField, value);
                                            form.clearErrors(reasonField);
                                        }}
                                        rows={3}
                                        maxLength={500}
                                        required
                                    />
                                    <FieldDescription className="mt-1 block text-xs text-admin-muted">
                                        The customer will see this reason in My
                                        Orders.
                                    </FieldDescription>
                                    {form.errors[reasonField] && (
                                        <FieldError
                                            match
                                            className="mt-1 block text-xs text-admin-danger"
                                        >
                                            {form.errors[reasonField]}
                                        </FieldError>
                                    )}
                                </Field>
                                {hasRefund && (
                                    <p className="text-sm text-admin-muted">
                                        {order.refund_mode === 'demo'
                                            ? `A test refund of ${formatMoney(refundAmount ?? '0', undefined, order.currency_code)} will be recorded.`
                                            : order.refund_mode === 'stripe'
                                              ? `Stripe will process a refund of ${formatMoney(refundAmount ?? '0', undefined, order.currency_code)} to the original payment method.`
                                              : `A refund of ${formatMoney(refundAmount ?? '0', undefined, order.currency_code)} will be added to Transactions for manual processing.`}
                                    </p>
                                )}
                                {order.failed_delivery_refund && (
                                    <p className="text-sm text-admin-muted">
                                        Delivery fee excluded ·{' '}
                                        {formatMoney(
                                            order.failed_delivery_refund
                                                .deliveryChargeExcluded,
                                            undefined,
                                            order.currency_code,
                                        )}
                                    </p>
                                )}
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        type="submit"
                                        className={primaryClass}
                                        disabled={form.processing}
                                    >
                                        {pending === resolutionAction
                                            ? 'Saving…'
                                            : failedDelivery
                                              ? hasRefund
                                                  ? 'Mark unsuccessful and initiate refund'
                                                  : 'Confirm unsuccessful delivery'
                                              : hasRefund
                                                ? 'Cancel and initiate refund'
                                                : 'Confirm cancellation'}
                                    </Button>
                                    <Button
                                        type="button"
                                        className={secondaryClass}
                                        disabled={form.processing}
                                        onClick={() => toggleResolution(false)}
                                    >
                                        {failedDelivery
                                            ? 'Go back'
                                            : 'Keep order'}
                                    </Button>
                                </div>
                            </form>
                        ) : (
                            <Button
                                type="button"
                                ref={resolutionTrigger}
                                className={`admin-glass-pill text-admin-danger ${actionClass}`}
                                disabled={form.processing}
                                onClick={() => toggleResolution(true)}
                            >
                                {resolutionLabel}
                            </Button>
                        )}
                    </section>
                )}

                {resolutionReason && (
                    <section className={sectionClass} data-order-resolution>
                        <h3 className="text-sm font-semibold">
                            {order.delivery_failure_reason
                                ? 'Unsuccessful delivery'
                                : 'Cancellation details'}
                        </h3>
                        {order.delivery_failed_at && (
                            <p className="text-sm text-admin-muted">
                                <time dateTime={order.delivery_failed_at}>
                                    {new Date(
                                        order.delivery_failed_at,
                                    ).toLocaleString('en-QA', {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                        timeZone: 'Asia/Qatar',
                                    })}
                                </time>
                            </p>
                        )}
                        <p className="text-sm wrap-anywhere whitespace-pre-wrap text-admin-muted">
                            {resolutionReason}
                        </p>
                        {order.refund && (
                            <div className="space-y-2 border-t border-admin-line pt-3">
                                <p className="flex flex-wrap justify-between gap-x-3 text-sm font-medium">
                                    <span>{order.refund.status}</span>
                                    <span className="tabular-nums">
                                        {formatMoney(
                                            order.refund.amount,
                                            undefined,
                                            order.currency_code,
                                        )}
                                    </span>
                                </p>
                                {order.refund.deliveryChargeExcluded !==
                                    null && (
                                    <p className="text-sm text-admin-muted">
                                        Delivery fee excluded ·{' '}
                                        {formatMoney(
                                            order.refund.deliveryChargeExcluded,
                                            undefined,
                                            order.currency_code,
                                        )}
                                    </p>
                                )}
                                <p className="text-sm wrap-anywhere text-admin-muted">
                                    Refund reference {order.refund.reference}
                                </p>
                                {order.refund.pending && !order.refund.automatic && (
                                    <form
                                        className="space-y-3"
                                        onSubmit={(event) => {
                                            event.preventDefault();
                                            save('record-refund');
                                        }}
                                    >
                                        <p className="text-sm text-admin-muted">
                                            Process the refund through your
                                            payment provider, then enter its
                                            reference to mark it completed.
                                        </p>
                                        <Field
                                            name="refund_reference"
                                            invalid={Boolean(
                                                form.errors.refund_reference,
                                            )}
                                        >
                                            <FieldLabel className="mb-1 block text-sm font-medium">
                                                Payment provider refund
                                                reference
                                            </FieldLabel>
                                            <Input
                                                className={inputClass}
                                                value={
                                                    form.data.refund_reference
                                                }
                                                onValueChange={(value) => {
                                                    form.setData(
                                                        'refund_reference',
                                                        value,
                                                    );
                                                    form.clearErrors(
                                                        'refund_reference',
                                                    );
                                                }}
                                                autoComplete="off"
                                                maxLength={120}
                                                required
                                            />
                                            {form.errors.refund_reference && (
                                                <FieldError
                                                    match
                                                    className="mt-1 block text-xs text-admin-danger"
                                                >
                                                    {
                                                        form.errors
                                                            .refund_reference
                                                    }
                                                </FieldError>
                                            )}
                                        </Field>
                                        <Button
                                            type="submit"
                                            className={primaryClass}
                                            disabled={form.processing}
                                        >
                                            {pending === 'record-refund'
                                                ? 'Recording…'
                                                : 'Record completed refund'}
                                        </Button>
                                    </form>
                                )}
                            </div>
                        )}
                    </section>
                )}

                <form
                    className={sectionClass}
                    onSubmit={(event) => {
                        event.preventDefault();
                        save('details');
                    }}
                >
                    <h3 className="text-sm font-semibold">Payment details</h3>
                    {order.payment_read_only && (
                        <p className="text-sm text-admin-muted">
                            {paymentStatuses[order.payment_status]}
                        </p>
                    )}
                    <div
                        className={
                            order.payment_read_only ? 'hidden' : 'grid gap-3'
                        }
                    >
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                                <label
                                    htmlFor={paymentStatusId}
                                    className="mb-1 block text-sm font-medium"
                                >
                                    Payment status
                                </label>
                                <ChoiceDropdown
                                    id={paymentStatusId}
                                    label="Payment status"
                                    value={fields.payment_status}
                                    onChange={(value) =>
                                        editField(
                                            'payment_status',
                                            Number(value),
                                        )
                                    }
                                    options={choicesFromLabels(
                                        paymentStatuses,
                                    ).filter(
                                        (choice) =>
                                            !workflow.managedPaymentStatuses.includes(
                                                Number(choice.value),
                                            ),
                                    )}
                                    className={inputClass}
                                    disabled={form.processing}
                                />
                                {form.errors.payment_status && (
                                    <p
                                        role="alert"
                                        className="mt-1 text-xs text-admin-danger"
                                    >
                                        {form.errors.payment_status}
                                    </p>
                                )}
                            </div>
                            <div>
                                <label
                                    htmlFor={paymentMethodId}
                                    className="mb-1 block text-sm font-medium"
                                >
                                    Payment method (optional)
                                </label>
                                <ChoiceDropdown
                                    id={paymentMethodId}
                                    name="payment_method"
                                    label="Payment method"
                                    popupClassName="order-payment-method-popup"
                                    value={fields.payment_method}
                                    onChange={(value) =>
                                        editField(
                                            'payment_method',
                                            value === '' ? '' : Number(value),
                                        )
                                    }
                                    options={[
                                        {
                                            value: '',
                                            label: 'No method selected',
                                        },
                                        ...choicesFromLabels(
                                            paymentMethods,
                                        ).filter(
                                            (choice) =>
                                                !workflow.managedPaymentMethods.includes(
                                                    Number(choice.value),
                                                ),
                                        ),
                                    ]}
                                    className={inputClass}
                                    disabled={form.processing}
                                />
                                {order.payment_method === null &&
                                    order.legacy_payment_method && (
                                        <p className="mt-1 text-xs break-words text-admin-muted">
                                            Previously recorded as{' '}
                                            {order.legacy_payment_method}
                                        </p>
                                    )}
                                {form.errors.payment_method && (
                                    <p
                                        role="alert"
                                        tabIndex={-1}
                                        data-order-error
                                        className="mt-1 text-xs text-admin-danger"
                                    >
                                        {form.errors.payment_method}
                                    </p>
                                )}
                            </div>
                            {field({
                                name: 'payment_reference',
                                label: 'Payment reference (optional)',
                                maxLength: 120,
                            })}
                        </div>
                        <Field
                            name="payment_proof"
                            invalid={Boolean(form.errors.payment_proof)}
                        >
                            <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                <FieldLabel className="text-sm font-medium">
                                    Payment proof (optional)
                                </FieldLabel>
                                {order.has_payment_proof && (
                                    <a
                                        className="rounded-sm text-xs font-medium text-admin-ink underline underline-offset-4 hover:decoration-2"
                                        href={`/admin/orders/${order.id}/payment-proof`}
                                        download
                                    >
                                        Download current proof
                                    </a>
                                )}
                            </div>
                            <Input
                                type="file"
                                ref={proofInput}
                                accept="application/pdf,image/jpeg,image/png,image/webp"
                                disabled={form.processing}
                                className={`${inputClass} block cursor-pointer file:mr-3 file:cursor-pointer file:rounded-md file:bg-admin-selected file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-admin-on-selected hover:file:brightness-95 disabled:cursor-default`}
                                onChange={(event) =>
                                    form.setData(
                                        'payment_proof',
                                        event.currentTarget.files?.[0] ?? null,
                                    )
                                }
                            />
                            <FieldDescription className="mt-1 block text-xs text-admin-muted">
                                PDF, JPEG, PNG or WebP, up to 2 MB.
                                {order.has_payment_proof &&
                                    ' Saving a new file replaces the current proof.'}
                            </FieldDescription>
                            <FieldError
                                match
                                className="mt-1 block text-xs text-admin-danger"
                            >
                                {form.errors.payment_proof}
                            </FieldError>
                        </Field>
                    </div>
                    {order.transactions.length > 0 && (
                        <div>
                            <h4 className="mb-1 text-sm font-semibold">
                                Transactions
                            </h4>
                            <ul className="space-y-2">
                                {order.transactions.map((transaction) => (
                                    <li
                                        key={transaction.id}
                                        className="text-sm wrap-anywhere text-admin-muted"
                                    >
                                        {transaction.reference} ·{' '}
                                        {paymentGateways[transaction.gateway]} ·{' '}
                                        {
                                            transactionStatuses[
                                                transaction.status
                                            ]
                                        }{' '}
                                        ·{' '}
                                        {formatMoney(
                                            transaction.amount,
                                            undefined,
                                            order.currency_code,
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    <Field name="notes" invalid={Boolean(form.errors.notes)}>
                        <FieldLabel className="mb-1 block text-sm font-medium">
                            Internal notes (optional)
                        </FieldLabel>
                        <Textarea
                            rows={2}
                            maxLength={2000}
                            value={fields.notes}
                            onValueChange={(value) => editField('notes', value)}
                            className={inputClass}
                        />
                        <FieldError
                            match
                            className="mt-1 block text-xs text-admin-danger"
                        >
                            {form.errors.notes}
                        </FieldError>
                    </Field>
                    <Button
                        type="submit"
                        className={secondaryClass}
                        disabled={form.processing}
                    >
                        {pending === 'details'
                            ? 'Saving details…'
                            : 'Save details'}
                    </Button>
                </form>
            </div>
        </>
    );
}
