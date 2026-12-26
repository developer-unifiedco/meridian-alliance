import { formatMoney } from '@/lib/money';

export type OrderTax = {
    name: string;
    purpose: string;
    rate: string;
    amount: string | number;
};

export function taxLabel({ name, rate }: Pick<OrderTax, 'name' | 'rate'>) {
    return `${name} (${Number(rate)}%)`;
}

export function OrderTotals({
    subtotal,
    delivery,
    tax,
    discountAmount,
    discountCode,
    total,
    freeDeliveryThreshold,
    precision,
    currency,
    deliveryArea,
    className,
    checkout = false,
    hideTotal = false,
}: {
    subtotal: number | string;
    delivery: number | string | null;
    tax?: OrderTax | null;
    discountAmount?: number | string;
    discountCode?: string | null;
    total: number | string | null;
    currency?: string;
    deliveryArea?: string | null;
    freeDeliveryThreshold?: string | null;
    precision?: 2 | 3;
    className?: string;
    checkout?: boolean;
    hideTotal?: boolean;
}) {
    return (
        <div className={className}>
            <dl className="space-y-2 text-sm tabular-nums">
                <div className="flex justify-between gap-3">
                    <dt>{checkout ? 'Item total' : 'Subtotal'}</dt>
                    <dd>{formatMoney(subtotal, precision, currency)}</dd>
                </div>
                {Number(discountAmount ?? 0) > 0 && (
                    <div className="flex justify-between gap-3">
                        <dt className="min-w-0 wrap-anywhere">
                            Discount{discountCode && ' · ' + discountCode}
                        </dt>
                        <dd className="shrink-0">
                            −
                            {formatMoney(
                                discountAmount ?? 0,
                                precision,
                                currency,
                            )}
                        </dd>
                    </div>
                )}
                <div className="flex justify-between gap-3">
                    <dt>
                        Delivery fee
                        {deliveryArea && (
                            <span className="block text-xs opacity-80">
                                {deliveryArea}
                            </span>
                        )}
                    </dt>
                    <dd>
                        {delivery === null
                            ? 'Choose an address'
                            : Number(delivery) === 0
                              ? 'Free'
                              : formatMoney(delivery, precision, currency)}
                    </dd>
                </div>
                {tax && (
                    <div className="flex justify-between gap-3">
                        <dt className="min-w-0 wrap-anywhere">
                            {taxLabel(tax)}
                            <span className="block text-xs opacity-80">
                                {tax.purpose}
                            </span>
                        </dt>
                        <dd className="shrink-0">
                            {formatMoney(tax.amount, precision, currency)}
                        </dd>
                    </div>
                )}
                {!hideTotal && (
                    <div className="order-totals-final flex justify-between gap-3 font-semibold">
                        <dt>{checkout ? 'Order total' : 'Total'}</dt>
                        <dd>
                            {total === null
                                ? checkout
                                    ? 'Pending delivery fee'
                                    : '—'
                                : formatMoney(total, precision, currency)}
                        </dd>
                    </div>
                )}
            </dl>
            {freeDeliveryThreshold != null && (
                <p className="mt-2 text-sm">
                    {checkout ? (
                        <>
                            Free delivery from{' '}
                            {formatMoney(
                                freeDeliveryThreshold,
                                precision,
                                currency,
                            )}{' '}
                            after discounts.
                        </>
                    ) : (
                        <>
                            Free delivery on orders of{' '}
                            {formatMoney(
                                freeDeliveryThreshold,
                                precision,
                                currency,
                            )}{' '}
                            or more.
                        </>
                    )}
                </p>
            )}
        </div>
    );
}
