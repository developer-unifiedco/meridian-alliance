import { Head, Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import type { ComponentProps } from 'react';
import {
    AdminPagination,
    type AdminPage,
} from '@/components/admin/admin-pagination';
import { OrderAddress } from '@/components/order-address';
import { AdminOrderAmount } from '@/components/admin/order-amount';
import type { OrderTax } from '@/components/order-totals';
import { useOrderUpdates } from '@/hooks/use-order-updates';

type Order = {
    id: number;
    number: string;
    status: string;
    paymentStatus: string;
    total: string;
    currency: string;
    tax: OrderTax | null;
    createdAt: string | null;
};

type SavedAddress = ComponentProps<typeof OrderAddress>['address'] & {
    id: number;
    label: string;
};

const dateFormat = new Intl.DateTimeFormat('en-QA', {
    dateStyle: 'medium',
    timeZone: 'Asia/Qatar',
});

function DateValue({ date }: { date: string | null }) {
    return date ? (
        <time dateTime={date}>{dateFormat.format(new Date(date))}</time>
    ) : (
        '—'
    );
}

export default function AdminCustomerShow({
    customer,
    customersUrl,
    orders,
    addresses,
}: {
    customer: {
        name: string;
        email: string;
        phone: string | null;
        country: string | null;
        area: string | null;
        marketing: boolean;
        created_at: string | null;
    };
    customersUrl: string;
    orders: AdminPage<Order>;
    addresses: AdminPage<SavedAddress>;
}) {
    useOrderUpdates('orders');
    return (
        <>
            <Head title={`${customer.name} — Customers`} />
            <div className="flex flex-col gap-4">
                <header className="admin-glass-card p-4 sm:p-5">
                    <Link
                        href={customersUrl}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-admin-muted hover:text-admin-ink"
                    >
                        <ArrowLeft aria-hidden="true" className="size-4" />
                        Back to customers
                    </Link>
                    <h1 className="mt-2 text-2xl font-semibold wrap-anywhere text-admin-ink">
                        {customer.name}
                    </h1>
                    <dl className="mt-4 grid gap-x-8 gap-y-3 border-t border-admin-line pt-4 text-sm sm:grid-cols-3">
                        <div className="min-w-0">
                            <dt className="text-xs font-medium text-admin-muted">
                                Email
                            </dt>
                            <dd className="mt-1 wrap-anywhere text-admin-ink">
                                {customer.email}
                            </dd>
                        </div>
                        <div className="min-w-0">
                            <dt className="text-xs font-medium text-admin-muted">
                                Phone
                            </dt>
                            <dd className="mt-1 wrap-anywhere text-admin-ink">
                                {customer.phone || '—'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-admin-muted">
                                Customer since
                            </dt>
                            <dd className="mt-1 text-admin-ink">
                                <DateValue date={customer.created_at} />
                            </dd>
                        </div>
                        {([
                            ['Country', customer.country],
                            ['Area', customer.area],
                            ['Marketing emails', customer.marketing ? 'Subscribed' : 'Not subscribed'],
                        ] as const).map(([label, value]) => (
                            <div key={label}>
                                <dt className="text-xs font-medium text-admin-muted">{label}</dt>
                                <dd className="mt-1 wrap-anywhere text-admin-ink">{value ?? '—'}</dd>
                            </div>
                        ))}
                    </dl>
                </header>

                <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(250px,0.48fr)]">
                    <section
                        aria-labelledby="customer-orders"
                        className="admin-glass-card min-w-0"
                    >
                        <h2
                            id="customer-orders"
                            className="px-4 py-3.5 text-base font-semibold text-admin-ink"
                        >
                            Orders
                        </h2>
                        {orders.data.length ? (
                            <table className="w-full border-t border-admin-line text-left text-sm">
                                <thead className="border-b border-admin-line text-xs text-admin-muted">
                                    <tr>
                                        <th
                                            scope="col"
                                            className="py-3 pr-2 pl-4 font-medium"
                                        >
                                            Order
                                        </th>
                                        <th
                                            scope="col"
                                            className="hidden px-2 py-3 font-medium sm:table-cell"
                                        >
                                            Date
                                        </th>
                                        <th
                                            scope="col"
                                            className="px-2 py-3 font-medium"
                                        >
                                            Status
                                        </th>
                                        <th
                                            scope="col"
                                            className="hidden px-2 py-3 font-medium sm:table-cell"
                                        >
                                            Payment
                                        </th>
                                        <th
                                            scope="col"
                                            className="py-3 pr-4 pl-2 text-right font-medium"
                                        >
                                            Total
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-admin-line">
                                    {orders.data.map((order) => (
                                        <tr key={order.id}>
                                            <th
                                                scope="row"
                                                className="py-3 pr-2 pl-4 font-normal wrap-anywhere"
                                            >
                                                <Link
                                                    href={`/admin/orders?search=${encodeURIComponent(order.number)}`}
                                                    aria-label={`Find order ${order.number} in Orders`}
                                                    className="rounded-sm font-semibold text-admin-ink underline-offset-4 hover:underline"
                                                >
                                                    {order.number}
                                                </Link>
                                                <p className="mt-1 text-xs text-admin-muted sm:hidden">
                                                    <DateValue
                                                        date={order.createdAt}
                                                    />
                                                </p>
                                            </th>
                                            <td className="hidden px-2 py-3 text-xs text-admin-muted sm:table-cell">
                                                <DateValue
                                                    date={order.createdAt}
                                                />
                                            </td>
                                            <td className="px-2 py-3">
                                                <span className="inline-block rounded-lg bg-admin-selected px-2 py-1 text-xs font-medium text-admin-on-selected">
                                                    {order.status}
                                                </span>
                                                <p className="mt-1 text-xs text-admin-muted sm:hidden">
                                                    {order.paymentStatus}
                                                </p>
                                            </td>
                                            <td className="hidden px-2 py-3 text-xs text-admin-muted sm:table-cell">
                                                {order.paymentStatus}
                                            </td>
                                            <td className="py-3 pr-4 pl-2 text-right font-medium whitespace-nowrap text-admin-ink tabular-nums">
                                                <AdminOrderAmount
                                                    total={order.total}
                                                    currency={order.currency}
                                                    tax={order.tax}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <p className="border-t border-admin-line px-4 py-5 text-sm text-admin-muted">
                                {orders.total === 0
                                    ? 'This customer hasn’t placed an order yet.'
                                    : 'No orders on this page.'}
                            </p>
                        )}
                        <AdminPagination
                            page={orders}
                            label="Customer order pages"
                        />
                    </section>

                    <section
                        aria-labelledby="customer-addresses"
                        className="admin-glass-card min-w-0"
                    >
                        <h2
                            id="customer-addresses"
                            className="px-4 py-3.5 text-base font-semibold text-admin-ink"
                        >
                            Saved addresses
                        </h2>
                        {addresses.data.length ? (
                            <ul className="divide-y divide-admin-line border-t border-admin-line">
                                {addresses.data.map((address) => (
                                    <li
                                        key={address.id}
                                        className="space-y-2 px-4 py-4 text-sm text-admin-muted"
                                    >
                                        <h3 className="font-semibold text-admin-ink">
                                            {address.label}
                                        </h3>
                                        <OrderAddress address={address} />
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="border-t border-admin-line px-4 py-5 text-sm text-admin-muted">
                                {addresses.total === 0
                                    ? 'This customer hasn’t saved an address yet.'
                                    : 'No addresses on this page.'}
                            </p>
                        )}
                        <AdminPagination
                            page={addresses}
                            label="Saved address pages"
                        />
                    </section>
                </div>
            </div>
        </>
    );
}
