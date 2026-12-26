import { Head, Link, router } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import { Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
    AdminPagination,
    type AdminPage,
} from '@/components/admin/admin-pagination';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { useOrderUpdates } from '@/hooks/use-order-updates';
import { formatMoney } from '@/lib/money';

type Transaction = {
    id: number;
    reference: string;
    orderNumber: string;
    orderUrl: string;
    customer: string;
    gateway: string;
    status: string;
    amount: string;
    currency: string;
    createdAt: string | null;
};

type Filters = { search: string; status: string };

const dateFormat = new Intl.DateTimeFormat('en-QA', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Qatar',
});

function TransactionFilters({
    filters,
    statuses,
}: {
    filters: Filters;
    statuses: Record<number, string>;
}) {
    const [search, setSearch] = useState(filters.search);
    const [status, setStatus] = useState(filters.status);
    const [loading, setLoading] = useState(false);

    function apply(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        router.get(
            '/admin/transactions',
            { search: search.trim() || undefined, status: status || undefined },
            {
                preserveState: true,
                replace: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );
    }

    return (
        <form
            role="search"
            aria-label="Transaction filters"
            onSubmit={apply}
            className="flex w-full flex-wrap items-center gap-2 lg:w-auto"
        >
            <div className="admin-glass-input focus-field flex min-h-11 min-w-0 basis-full items-center gap-2 rounded-xl px-3 sm:flex-1 lg:w-64">
                <Search
                    className="size-4 shrink-0 text-admin-muted"
                    aria-hidden="true"
                />
                <Input
                    type="search"
                    aria-label="Search by reference, order or customer"
                    placeholder="Reference, order or customer…"
                    maxLength={120}
                    value={search}
                    onValueChange={setSearch}
                    className="w-full min-w-0 bg-transparent text-sm"
                />
            </div>
            <ChoiceDropdown
                label="Filter by transaction status"
                value={status}
                onChange={setStatus}
                options={[
                    { value: '', label: 'All statuses' },
                    ...Object.entries(statuses).map(([value, label]) => ({
                        value,
                        label,
                    })),
                ]}
                searchable={false}
                className="admin-glass-input min-h-11 min-w-0 rounded-xl px-3 text-sm"
            />
            <Button
                type="submit"
                className="admin-btn-primary min-h-11 rounded-xl px-3 text-sm font-semibold"
                disabled={loading}
            >
                {loading ? 'Filtering…' : 'Filter'}
            </Button>
        </form>
    );
}

export default function AdminTransactions({
    transactions,
    filters,
    statuses,
}: {
    transactions: AdminPage<Transaction>;
    filters: Filters;
    statuses: Record<number, string>;
}) {
    useOrderUpdates('transactions');
    return (
        <>
            <Head title="Transactions" />
            <div className="flex min-w-0 flex-col gap-4 text-admin-ink">
                <header className="admin-glass-card flex flex-wrap items-center justify-between gap-4 p-4">
                    <div>
                        <h1 className="text-lg font-semibold">Transactions</h1>
                        <p className="mt-1 text-sm text-admin-muted tabular-nums">
                            {transactions.total}{' '}
                            {transactions.total === 1
                                ? 'transaction'
                                : 'transactions'}
                        </p>
                    </div>
                    <TransactionFilters
                        key={`${filters.status}:${filters.search}`}
                        filters={filters}
                        statuses={statuses}
                    />
                </header>
                <section
                    aria-label="Transaction results"
                    className="admin-glass-card min-w-0 overflow-hidden"
                >
                    {transactions.data.length === 0 ? (
                        <p className="p-5 text-sm text-admin-muted">
                            {filters.search || filters.status
                                ? 'No transactions match these filters.'
                                : 'Transactions will appear here after checkout.'}
                        </p>
                    ) : (
                        <table className="w-full text-left text-sm">
                            <thead className="border-b border-admin-line text-admin-muted">
                                <tr>
                                    <th
                                        scope="col"
                                        className="px-3 py-3 font-medium sm:px-4"
                                    >
                                        Transaction
                                    </th>
                                    <th
                                        scope="col"
                                        className="hidden px-3 py-3 font-medium lg:table-cell"
                                    >
                                        Customer
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-2 py-3 font-medium sm:px-3"
                                    >
                                        Status
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-3 py-3 text-right font-medium sm:px-4"
                                    >
                                        Amount
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-admin-line">
                                {transactions.data.map((transaction) => (
                                    <tr
                                        key={transaction.id}
                                        className="align-top"
                                    >
                                        <td className="px-3 py-3 wrap-anywhere sm:px-4">
                                            <p className="font-medium">
                                                {transaction.reference}
                                            </p>
                                            <Link
                                                href={transaction.orderUrl}
                                                className="mt-1 inline-flex min-h-8 items-center text-xs underline underline-offset-4"
                                            >
                                                {transaction.orderNumber}
                                            </Link>
                                            {transaction.createdAt && (
                                                <time
                                                    dateTime={
                                                        transaction.createdAt
                                                    }
                                                    className="block text-xs text-admin-muted"
                                                >
                                                    {dateFormat.format(
                                                        new Date(
                                                            transaction.createdAt,
                                                        ),
                                                    )}
                                                </time>
                                            )}
                                        </td>
                                        <td className="hidden px-3 py-3 wrap-anywhere lg:table-cell">
                                            {transaction.customer}
                                        </td>
                                        <td className="px-2 py-3 sm:px-3">
                                            <p>{transaction.status}</p>
                                            <p className="mt-1 text-xs text-admin-muted">
                                                {transaction.gateway}
                                            </p>
                                        </td>
                                        <td className="px-3 py-3 text-right font-medium whitespace-nowrap tabular-nums sm:px-4">
                                            {formatMoney(
                                                transaction.amount,
                                                3,
                                                transaction.currency,
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    <AdminPagination
                        page={transactions}
                        label="Transaction pages"
                    />
                </section>
            </div>
        </>
    );
}
