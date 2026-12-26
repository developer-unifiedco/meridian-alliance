import '../../../css/customer-order.css';
import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeft, ArrowUpRight, CalendarDays, Check, Download, LifeBuoy } from 'lucide-react';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { BrowserNotificationSettings } from '@/components/browser-notification-settings';
import { OrderAddress } from '@/components/order-address';
import type { OrderReturn } from '@/components/order-return-details';
import { OrderTotals, type OrderTax } from '@/components/order-totals';
import { OrderProductThumbnail } from '@/components/storefront/order-product-thumbnail';
import { useStorefront } from '@/hooks/use-storefront';
import { useOrderUpdates } from '@/hooks/use-order-updates';
import { formatMoney } from '@/lib/money';
import type { OrderSummary } from './index';
import { OrderActions } from './order-actions';

type Order = OrderSummary & {
    timeZone: string;
    awaitingReview: boolean;
    testPayment: boolean;
    cancellationReason: string | null;
    canCancel: boolean;
    returns: OrderReturn[];
    returnQuantities: Record<number, number>;
    returnRequestKey: string | null;
    progress: {
        label: string;
        date: string | null;
        state: 'complete' | 'current' | 'upcoming' | 'stopped';
    }[];
    deliveryClosed: boolean;
    deliveryEstimate: { start: string; end: string } | null;
    deliveryFailure: { reason: string; date: string } | null;
    refund: {
        status: string;
        amount: string;
        reference: string;
        pending: boolean;
        deliveryChargeExcluded: string | null;
    } | null;
    shippingAddress: ComponentProps<typeof OrderAddress>['address'];
    subtotal: string;
    discountAmount: string;
    discountCode: string | null;
    shippingAmount: string;
    deliveryArea: string | null;
    currency: string;
    tax: OrderTax | null;
    items: {
        id: number;
        product_name: string;
        variant_name: string;
        quantity: number;
        total_price: string;
        image: string;
        href: string | null;
    }[];
    payment: {
        status: string;
        method: string | null;
        reference: string | null;
    };
    shipment: {
        carrier: string | null;
        trackingNumber: string | null;
        trackingUrl: string | null;
    } | null;
};

type Invoice =
    | { status: 'ready'; url: string }
    | { status: 'waiting' | 'preparing' | 'failed' | 'unavailable'; url: null };

const invoiceMessages: Record<Invoice['status'], string> = {
    waiting: 'Your invoice will be prepared once this order is confirmed.',
    preparing: 'We’re preparing your invoice.',
    ready: 'Your invoice is ready to download.',
    failed: 'We couldn’t prepare the invoice for this order.',
    unavailable: 'This order has no invoice.',
};

function OrderInvoice({ invoice }: { invoice: Invoice }) {
    return (
        <section className="order-side-section" aria-labelledby="order-invoice-heading">
            <h2 id="order-invoice-heading">Invoice</h2>
            <p role="status" className={invoice.status === 'ready' ? 'sr-only' : 'order-invoice-message'}>
                {invoiceMessages[invoice.status]}
            </p>
            {invoice.status === 'ready' && (
                <a className="order-action-button order-invoice-button" href={invoice.url} download>
                    <Download aria-hidden="true" /> Download invoice
                </a>
            )}
        </section>
    );
}

const estimateFormat = new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
});

function estimateLabel(estimate: Order['deliveryEstimate']) {
    if (!estimate) return 'To be confirmed';
    return estimateFormat.formatRange(
        new Date(estimate.start + 'T00:00:00Z'),
        new Date(estimate.end + 'T00:00:00Z'),
    );
}

function OrderTracking({ order }: { order: Order }) {
    const { progress, shipment } = order;
    const stepDateTime = new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: order.timeZone,
    });
    return (
        <section className="order-tracking" aria-labelledby="order-tracking">
            <div className="order-tracking-heading">
                <h2 id="order-tracking">Order tracking</h2>
                {!order.deliveryClosed && (
                    <div className="order-estimate">
                        <CalendarDays aria-hidden="true" />
                        <div>
                            <p>Estimated delivery</p>
                            <strong>{estimateLabel(order.deliveryEstimate)}</strong>
                        </div>
                    </div>
                )}
            </div>
            <ol className="order-milestones">
                {progress.map(({ label, date, state }) => (
                    <li
                        key={label}
                        data-state={state}
                        aria-current={state === 'current' ? 'step' : undefined}
                    >
                        <span className="order-milestone-marker" aria-hidden="true">
                            {state === 'complete' && <Check />}
                        </span>
                        <span className="order-milestone-label">{label}</span>
                        {date && <time dateTime={date}>{stepDateTime.format(new Date(date))}</time>}
                        {state !== 'current' && (
                            <span className="sr-only">
                                {state === 'complete'
                                    ? 'Completed'
                                    : state === 'stopped'
                                      ? 'Not reached'
                                      : 'Upcoming'}
                            </span>
                        )}
                    </li>
                ))}
            </ol>
            {shipment && (shipment.carrier || shipment.trackingNumber || shipment.trackingUrl) && (
                <div className="order-shipment">
                    <dl>
                        {shipment.carrier && (
                            <div>
                                <dt>Carrier</dt>
                                <dd>{shipment.carrier}</dd>
                            </div>
                        )}
                        {shipment.trackingNumber && (
                            <div>
                                <dt>Tracking ID</dt>
                                <dd translate="no">{shipment.trackingNumber}</dd>
                            </div>
                        )}
                    </dl>
                    {shipment.trackingUrl && (
                        <a className="order-inline-action" href={shipment.trackingUrl}>
                            Track shipment <ArrowUpRight aria-hidden="true" />
                        </a>
                    )}
                </div>
            )}
        </section>
    );
}

function ResolutionDetails({
    order,
    dateFormat,
}: {
    order: Order;
    dateFormat: Intl.DateTimeFormat;
}) {
    const reason = order.deliveryFailure?.reason ?? order.cancellationReason;
    if (!reason && !order.deliveryFailure && !order.refund) return null;

    return (
        <section className="order-resolution" aria-labelledby="order-resolution">
            <h2 id="order-resolution">
                {order.deliveryFailure ? 'Unsuccessful delivery' : 'Cancellation'}
            </h2>
            {order.deliveryFailure && (
                <p className="text-nm-muted">
                    Reported{' '}
                    <time dateTime={order.deliveryFailure.date}>
                        {dateFormat.format(new Date(order.deliveryFailure.date))}
                    </time>
                </p>
            )}
            {reason && <p className="wrap-anywhere whitespace-pre-wrap">{reason}</p>}
            {order.refund && (
                <dl className="order-detail-facts">
                    <div>
                        <dt>Refund</dt>
                        <dd>
                            {order.refund.status} ·{' '}
                            {formatMoney(order.refund.amount, undefined, order.currency)}
                        </dd>
                    </div>
                    {order.refund.deliveryChargeExcluded !== null && (
                        <div>
                            <dt>Delivery fee excluded</dt>
                            <dd>
                                {formatMoney(
                                    order.refund.deliveryChargeExcluded,
                                    undefined,
                                    order.currency,
                                )}
                            </dd>
                        </div>
                    )}
                    {!order.refund.pending && (
                        <div>
                            <dt>Refund reference</dt>
                            <dd className="wrap-anywhere" translate="no">
                                {order.refund.reference}
                            </dd>
                        </div>
                    )}
                </dl>
            )}
            {order.deliveryFailure && !order.refund && <p>No refund is due for this order.</p>}
        </section>
    );
}

function OrderItems({ order }: { order: Order }) {
    return (
        <section className="order-summary" aria-labelledby="order-items">
            <h2 id="order-items">Order summary</h2>
            <dl className="order-payment order-detail-facts" aria-label="Payment details">
                <div>
                    <dt>Payment status</dt>
                    <dd>{order.payment.status}</dd>
                </div>
                {order.payment.method && (
                    <div>
                        <dt>Payment method</dt>
                        <dd>{order.payment.method}</dd>
                    </div>
                )}
                {order.payment.reference && (
                    <div>
                        <dt>Payment reference</dt>
                        <dd translate="no">{order.payment.reference}</dd>
                    </div>
                )}
            </dl>
            {order.items.length > 0 && (
                <ul className="order-item-list">
                    {order.items.map((item) => {
                        const preview = (
                            <>
                                <OrderProductThumbnail
                                    image={item.image}
                                    name={item.product_name}
                                    className="size-20"
                                />
                                <span className="order-item-copy">
                                    <strong className="order-item-name">{item.product_name}</strong>
                                    <span>
                                        {item.variant_name && <>{item.variant_name} · </>}
                                        Qty {item.quantity}
                                    </span>
                                </span>
                            </>
                        );
                        return (
                            <li key={item.id}>
                                {item.href ? (
                                    <Link className="order-item-preview" href={item.href}>
                                        {preview}
                                    </Link>
                                ) : (
                                    <div className="order-item-preview">{preview}</div>
                                )}
                                <span className="order-item-price">
                                    {formatMoney(item.total_price, undefined, order.currency)}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
            <OrderTotals
                subtotal={order.subtotal}
                discountAmount={order.discountAmount}
                discountCode={order.discountCode}
                delivery={order.shippingAmount}
                deliveryArea={order.deliveryArea}
                currency={order.currency}
                tax={order.tax}
                total={order.total}
                className="order-totals"
            />
        </section>
    );
}

export default function MyOrder({
    order,
    invoice,
    pushPublicKey,
}: {
    order: Order;
    invoice: Invoice;
    pushPublicKey: string | null;
}) {
    useOrderUpdates('order', 'invoice', 'unreadNotifications');
    const { flash } = usePage();
    const { removePurchasedItems } = useStorefront();
    const purchasedItems = flash?.purchasedItems as
        | Parameters<typeof removePurchasedItems>[0]
        | undefined;
    const justPlaced = flash?.placedOrder === true;
    const handledReceipt = useRef<string | null>(null);
    const [receiptNumber, setReceiptNumber] = useState<string | null>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const dateFormat = new Intl.DateTimeFormat('en', {
        dateStyle: 'medium',
        timeZone: order.timeZone,
    });

    useEffect(() => {
        if (!justPlaced || handledReceipt.current === order.number) return;
        handledReceipt.current = order.number;
        setReceiptNumber(order.number);
        if (purchasedItems) removePurchasedItems(purchasedItems);
        heading.current?.focus();
    }, [justPlaced, order.number, purchasedItems, removePurchasedItems]);

    return (
        <main id="main" tabIndex={-1} className="customer-order">
            <Head title={`Order ${order.number}`} />
            <header className="order-page-header">
                <Link className="order-back order-inline-action" href="/my-orders">
                    <ArrowLeft aria-hidden="true" /> My orders
                </Link>
                <div className="order-header-row">
                    <div>
                        <div className="order-title-row">
                            <h1 ref={heading} tabIndex={-1}>
                                Order <span translate="no">{order.number}</span>
                            </h1>
                            <span className="order-status" role="status">{order.status}</span>
                        </div>
                        {order.createdAt && (
                            <p className="order-placed">
                                Placed{' '}
                                <time dateTime={order.createdAt}>
                                    {dateFormat.format(new Date(order.createdAt))}
                                </time>
                            </p>
                        )}
                    </div>
                    <Link
                        className="order-action-button order-help"
                        href={`/my-support/new?order=${encodeURIComponent(order.number)}`}
                    >
                        <LifeBuoy aria-hidden="true" /> Get help
                    </Link>
                </div>
                {order.awaitingReview && (
                    <p className="order-header-note">
                        Our team will review your order before confirming it.
                    </p>
                )}
                {(justPlaced || receiptNumber === order.number) && order.testPayment && !order.shipment && !order.deliveryClosed && (
                    <p className="order-header-note">
                        Your order is ready for dispatch. This checkout used a test payment.
                    </p>
                )}
            </header>

            <OrderTracking order={order} />
            {!order.deliveryClosed && (
                <BrowserNotificationSettings publicKey={pushPublicKey} compact />
            )}
            <ResolutionDetails order={order} dateFormat={dateFormat} />

            <div className="order-content">
                <OrderItems order={order} />
                <div className="order-sidebar">
                    <section className="order-side-section" aria-labelledby="delivery-address">
                        <h2 id="delivery-address">Delivery address</h2>
                        <OrderAddress address={order.shippingAddress} />
                    </section>
                    <OrderInvoice invoice={invoice} />
                    <OrderActions
                        key={order.number}
                        number={order.number}
                        currency={order.currency}
                        canCancel={order.canCancel}
                        returns={order.returns}
                        returnQuantities={order.returnQuantities}
                        returnRequestKey={order.returnRequestKey}
                        items={order.items}
                    />
                </div>
            </div>
        </main>
    );
}
