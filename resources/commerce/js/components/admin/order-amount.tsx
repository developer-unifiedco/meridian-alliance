import { taxLabel, type OrderTax } from '@/components/order-totals';
import { formatMoney } from '@/lib/money';

export function AdminOrderAmount({
    total,
    tax,
    precision = 2,
    currency,
}: {
    total: string;
    tax: OrderTax | null;
    precision?: 2 | 3;
    currency: string;
}) {
    return (
        <>
            <span className="whitespace-nowrap tabular-nums">
                {formatMoney(total, precision, currency)}
            </span>
            {tax && (
                <p className="text-xs font-normal wrap-anywhere whitespace-normal text-admin-muted">
                    {taxLabel(tax)} ·{' '}
                    <span className="whitespace-nowrap tabular-nums">
                        {formatMoney(tax.amount, precision, currency)}
                    </span>
                </p>
            )}
        </>
    );
}
