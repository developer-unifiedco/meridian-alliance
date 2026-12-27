import { formatMoney } from '@/lib/money';

export type OrderReturn = {
    id: number;
    status: 'requested' | 'approved' | 'declined' | 'completed';
    createdAt: string;
    items: { id: number; name: string; variant: string; quantity: number }[];
    reason: string;
    customerMessage: string | null;
    selectedRefund?: string | null;
    refund: {
        status: string;
        amount: string;
        pending: boolean;
        automatic: boolean;
        reference: string;
    } | null;
};

const statuses = {
    requested: 'Awaiting review',
    approved: 'Approved',
    declined: 'Declined',
    completed: 'Completed',
};

export function OrderReturnDetails({
    item,
    currency,
    date,
}: {
    item: OrderReturn;
    currency: string;
    date: string;
}) {
    return (
        <div className="space-y-2 text-sm wrap-anywhere">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="font-semibold">Return #{item.id}</p>
                <span>{statuses[item.status]}</span>
            </div>
            <time className="block text-xs" dateTime={item.createdAt}>
                {date}
            </time>
            <ul className="space-y-1">
                {item.items.map((line) => (
                    <li key={line.id} className="flex justify-between gap-3">
                        <span>
                            {line.name}
                            {line.variant ? ` · ${line.variant}` : ''}
                        </span>
                        <span className="shrink-0 tabular-nums">
                            Qty {line.quantity}
                        </span>
                    </li>
                ))}
            </ul>
            <div>
                <p className="font-medium">Reason</p>
                <p className="whitespace-pre-wrap">{item.reason}</p>
            </div>
            {item.customerMessage && (
                <div>
                    <p className="font-medium">
                        Message from Meridian Alliance
                    </p>
                    <p className="whitespace-pre-wrap">
                        {item.customerMessage}
                    </p>
                </div>
            )}
            {item.refund && (
                <div>
                    <p className="font-medium">{item.refund.status}</p>
                    <p className="tabular-nums">
                        {formatMoney(item.refund.amount, 3, currency)}
                    </p>
                    {!item.refund.pending && (
                        <p>Reference {item.refund.reference}</p>
                    )}
                </div>
            )}
        </div>
    );
}
