import {
    BestSellers,
    OrderMix,
    SalesTrend,
    type SalesPoint,
    type StatusCount,
    type TopProduct,
} from '@/components/admin/dashboard-charts';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { AdminOrderAmount } from '@/components/admin/order-amount';
import type { OrderTax } from '@/components/order-totals';
import { formatMoney } from '@/lib/money';
import { Head, Link, router, usePoll } from '@inertiajs/react';
import {
    ArrowUpRight,
    Coins,
    PackageCheck,
    PackageOpen,
    ReceiptText,
    ShoppingBag,
    Truck,
    Users,
    Wallet,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import type { AdminCounts } from '@/hooks/use-admin-counts';

const refreshInterval = 15_000;
const periods = [7, 14, 30].map((days) => ({
    value: String(days),
    label: `Last ${days} days`,
}));
const countFormatter = new Intl.NumberFormat('en-QA');

type RecentOrder = {
    id: number;
    number: string;
    customer: string | null;
    placedAt: string | null;
    status: string | null;
    paymentStatus: string | null;
    total: string;
    currency: string;
    tax: OrderTax | null;
};

type Props = {
    currencies: string[];
    sales: {
        days: number;
        currency: string;
        orderCount: number;
        paidOrderCount: number;
        paidRevenue: number;
        unitsSold: number;
        customerCount: number;
        dailyRevenue: SalesPoint[];
        orderStatuses: StatusCount[];
        paymentStatuses: StatusCount[];
        topProducts: TopProduct[];
    };
    stats: {
        totalStockUnits: number;
        lowStockCount: number;
        trackedSkuCount: number;
        expiringSoonCount: number;
    };
    adminCounts: AdminCounts | null;
    recentOrders: RecentOrder[];
    updatedAt: string;
    storeTimezone: string;
};

export default function AdminDashboard({
    sales,
    currencies,
    stats,
    adminCounts,
    recentOrders,
    updatedAt,
    storeTimezone,
}: Props) {
    usePoll(refreshInterval, {
        only: ['sales', 'stats', 'adminCounts', 'recentOrders', 'updatedAt'],
    });

    const date = new Intl.DateTimeFormat('en-QA', {
        day: 'numeric',
        month: 'short',
        timeZone: storeTimezone,
    });
    const time = new Intl.DateTimeFormat('en-QA', {
        timeStyle: 'medium',
        timeZone: storeTimezone,
    });
    const salesRange = date.formatRange(
        new Date(sales.dailyRevenue[0].date),
        new Date(sales.dailyRevenue[sales.dailyRevenue.length - 1].date),
    );
    const salesMetrics = [
        {
            label: 'Paid revenue',
            value: formatMoney(sales.paidRevenue, 3, sales.currency),
            icon: Wallet,
        },
        {
            label: 'Orders placed',
            value: countFormatter.format(sales.orderCount),
            icon: ShoppingBag,
        },
        {
            label: 'Paid orders',
            value: countFormatter.format(sales.paidOrderCount),
            icon: ReceiptText,
        },
        {
            label: 'Units sold',
            value: countFormatter.format(sales.unitsSold),
            icon: PackageOpen,
        },
        {
            label: 'Avg. paid order',
            value: sales.paidOrderCount
                ? formatMoney(
                      sales.paidRevenue / sales.paidOrderCount,
                      undefined,
                      sales.currency,
                  )
                : '—',
            icon: Coins,
        },
        {
            label: 'Customers who ordered',
            value: countFormatter.format(sales.customerCount),
            icon: Users,
        },
    ];
    const queues = adminCounts && [
        {
            label: 'Pending shipment',
            count: adminCounts.pendingShipment,
            href: '/admin/orders/pending-shipment',
            icon: PackageCheck,
        },
        {
            label: 'In transit',
            count: adminCounts.inTransit,
            href: '/admin/orders/in-transit',
            icon: Truck,
        },
    ];

    return (
        <>
            <Head title="Overview" />

            <div className="flex min-w-0 flex-col gap-3 pb-4 text-admin-ink">
                <section
                    aria-labelledby="sales-heading"
                    className="admin-dashboard-summary admin-glass-card min-w-0 p-3.5 sm:px-5 sm:py-3.5"
                >
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                            <h1
                                id="sales-heading"
                                className="text-lg font-semibold"
                            >
                                Sales
                            </h1>
                            <span className="text-xs text-admin-muted">
                                {salesRange}
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            <ChoiceDropdown
                                label="Reporting currency"
                                value={sales.currency}
                                options={currencies.map((currency) => ({
                                    value: currency,
                                    label: currency,
                                }))}
                                searchable={currencies.length > 6}
                                className="admin-glass-input min-h-9 rounded-full px-3 text-xs"
                                onChange={(currency) =>
                                    router.get(
                                        '/admin',
                                        { days: sales.days, currency },
                                        {
                                            only: ['sales', 'updatedAt'],
                                            preserveState: true,
                                            preserveScroll: true,
                                        },
                                    )
                                }
                            />
                            <ChoiceDropdown
                                label="Reporting period"
                                value={sales.days}
                                options={periods}
                                className="admin-glass-input min-h-9 rounded-full px-3 text-xs"
                                onChange={(days) => {
                                    if (days !== String(sales.days)) {
                                        router.get(
                                            '/admin',
                                            { days, currency: sales.currency },
                                            {
                                                only: ['sales', 'updatedAt'],
                                                preserveState: true,
                                                preserveScroll: true,
                                            },
                                        );
                                    }
                                }}
                            />
                            <p className="text-xs text-admin-muted">
                                Updated{' '}
                                <time
                                    dateTime={updatedAt}
                                    className="tabular-nums"
                                >
                                    {time.format(new Date(updatedAt))}
                                </time>{' '}
                                Doha
                            </p>
                        </div>
                    </div>
                    <dl className="admin-dashboard-metrics mt-2.5 grid grid-cols-2 gap-3 border-t border-admin-line pt-2.5 min-[440px]:grid-cols-3 lg:grid-cols-6">
                        {salesMetrics.map(({ label, value, icon: Icon }) => (
                            <div key={label} className="min-w-0">
                                <dt className="flex min-w-0 items-center justify-between gap-1.5 text-xs text-admin-muted">
                                    {label}
                                    <span
                                        className="admin-metric-icon"
                                        aria-hidden="true"
                                    >
                                        <Icon size={14} strokeWidth={1.75} />
                                    </span>
                                </dt>
                                <dd
                                    className="mt-0.5 text-lg font-semibold tracking-tight wrap-anywhere tabular-nums sm:text-xl"
                                    style={
                                        {
                                            '--metric-length': value.length,
                                        } as CSSProperties
                                    }
                                >
                                    {value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </section>

                <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(18rem,1fr)]">
                    <section
                        aria-labelledby="trend-heading"
                        className="admin-glass-card min-w-0 p-3.5 sm:px-5"
                    >
                        <SalesTrend
                            points={sales.dailyRevenue}
                            date={date}
                            currency={sales.currency}
                        />
                    </section>

                    <section
                        aria-labelledby="order-summary-heading"
                        className="admin-order-summary admin-glass-card min-w-0 p-3.5 sm:px-5"
                    >
                        <OrderMix
                            orderStatuses={sales.orderStatuses}
                            paymentStatuses={sales.paymentStatuses}
                        />
                        {queues ? (
                            <ul
                                aria-label="Current order queues"
                                className="mt-3 grid grid-cols-2 gap-2 border-t border-admin-line pt-2"
                            >
                                {queues.map(
                                    ({ label, count, href, icon: Icon }) => (
                                        <li key={href}>
                                            <Link
                                                href={href}
                                                className="flex h-full min-h-10 items-center gap-1.5 rounded-md px-1 py-1 text-xs hover:bg-admin-ink/10 motion-safe:transition-colors"
                                            >
                                                <Icon
                                                    aria-hidden="true"
                                                    className="size-4 shrink-0 text-admin-muted"
                                                />
                                                <span className="min-w-0 flex-1 font-medium">
                                                    {label}
                                                </span>
                                                <span className="text-sm font-semibold tabular-nums">
                                                    {countFormatter.format(
                                                        count,
                                                    )}
                                                </span>
                                                <ArrowUpRight
                                                    aria-hidden="true"
                                                    className="size-3 shrink-0 text-admin-muted"
                                                />
                                            </Link>
                                        </li>
                                    ),
                                )}
                            </ul>
                        ) : (
                            <p className="mt-4 text-sm text-admin-muted">
                                Order queues are unavailable.
                            </p>
                        )}
                    </section>

                    <section
                        aria-labelledby="recent-orders-heading"
                        className="admin-glass-card min-w-0 p-3.5 sm:px-5"
                    >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                            <h2
                                id="recent-orders-heading"
                                className="text-base font-semibold"
                            >
                                Recent Orders
                            </h2>
                            <Link
                                href="/admin/orders"
                                className="admin-btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-admin-on-accent hover:brightness-95 motion-safe:transition-[filter,transform] motion-safe:active:scale-[0.98]"
                            >
                                View all orders
                                <ArrowUpRight
                                    aria-hidden="true"
                                    className="size-3.5"
                                />
                            </Link>
                        </div>

                        {recentOrders.length === 0 ? (
                            <div className="flex flex-col items-center gap-2 border-t border-admin-line py-9 text-center text-sm text-admin-muted">
                                <ShoppingBag
                                    aria-hidden="true"
                                    className="size-5"
                                />
                                <p>No orders have been placed yet.</p>
                            </div>
                        ) : (
                            <table
                                aria-labelledby="recent-orders-heading"
                                className="w-full table-fixed text-left text-sm"
                            >
                                <thead className="border-b border-admin-line text-xs text-admin-muted">
                                    <tr>
                                        <th
                                            scope="col"
                                            className="w-[35%] py-2 pr-2 font-medium sm:w-[24%]"
                                        >
                                            Order
                                        </th>
                                        <th
                                            scope="col"
                                            className="hidden w-[27%] py-2 pr-2 font-medium sm:table-cell"
                                        >
                                            Customer
                                        </th>
                                        <th
                                            scope="col"
                                            className="w-[32%] py-2 pr-2 font-medium sm:w-[29%]"
                                        >
                                            Status
                                        </th>
                                        <th
                                            scope="col"
                                            className="py-2 text-right font-medium"
                                        >
                                            Total
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-admin-line">
                                    {recentOrders.map((order) => (
                                        <tr key={order.id}>
                                            <th
                                                scope="row"
                                                className="py-2.5 pr-2 align-top font-normal"
                                            >
                                                <Link
                                                    href={`/admin/orders?${new URLSearchParams({ search: order.number })}`}
                                                    translate="no"
                                                    className="inline-block rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline"
                                                >
                                                    {order.number}
                                                </Link>
                                                {order.placedAt && (
                                                    <time
                                                        dateTime={
                                                            order.placedAt
                                                        }
                                                        className="mt-0.5 block text-xs text-admin-muted"
                                                    >
                                                        {date.format(
                                                            new Date(
                                                                order.placedAt,
                                                            ),
                                                        )}
                                                    </time>
                                                )}
                                                {order.customer && (
                                                    <span className="mt-1 block text-xs wrap-anywhere text-admin-muted sm:hidden">
                                                        {order.customer}
                                                    </span>
                                                )}
                                            </th>
                                            <td className="hidden py-2.5 pr-2 align-top wrap-anywhere sm:table-cell">
                                                {order.customer ?? '—'}
                                            </td>
                                            <td className="py-2.5 pr-2 align-top">
                                                <span className="inline-block rounded-lg bg-admin-selected px-2 py-0.5 text-xs font-medium wrap-anywhere text-admin-on-selected">
                                                    {order.status ?? '—'}
                                                </span>
                                                <span className="mt-0.5 block text-xs text-admin-muted">
                                                    {order.paymentStatus ?? '—'}
                                                </span>
                                            </td>
                                            <td className="py-2.5 text-right align-top text-xs font-medium wrap-anywhere tabular-nums sm:text-sm">
                                                <AdminOrderAmount
                                                    total={order.total}
                                                    currency={order.currency}
                                                    tax={order.tax}
                                                    precision={3}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </section>

                    <div className="flex min-w-0 flex-col gap-3">
                        <section
                            aria-labelledby="products-heading"
                            className="admin-glass-card min-w-0 p-3.5 sm:px-5"
                        >
                            <BestSellers
                                products={sales.topProducts}
                                currency={sales.currency}
                            />
                        </section>

                        <section
                            aria-labelledby="inventory-heading"
                            className="admin-inventory-overview admin-glass-card min-w-0 p-3.5 sm:px-5"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2
                                    id="inventory-heading"
                                    className="text-base font-semibold"
                                >
                                    Inventory
                                </h2>
                                <Link
                                    href="/admin/inventory"
                                    className="admin-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
                                >
                                    View inventory
                                    <ArrowUpRight
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                </Link>
                            </div>
                            {stats.trackedSkuCount > 0 && (
                                <div className="mt-2 text-xs text-admin-muted">
                                    <div
                                        aria-hidden="true"
                                        className="mb-1.5 h-2 overflow-hidden rounded-full bg-admin-accent/45"
                                    >
                                        <div
                                            className="h-full w-full origin-left rounded-full bg-admin-warning motion-safe:transition-transform motion-safe:duration-300"
                                            style={{
                                                transform: `scaleX(${stats.lowStockCount / stats.trackedSkuCount})`,
                                            }}
                                        />
                                    </div>
                                    {countFormatter.format(stats.lowStockCount)}{' '}
                                    of{' '}
                                    {countFormatter.format(
                                        stats.trackedSkuCount,
                                    )}{' '}
                                    warehouse stock records at or below
                                    threshold
                                </div>
                            )}
                            <dl className="mt-2 divide-y divide-admin-line border-y border-admin-line">
                                <div className="flex items-center justify-between gap-3 py-2">
                                    <dt className="text-xs text-admin-muted">
                                        Units in stock
                                    </dt>
                                    <dd className="text-sm font-semibold tabular-nums">
                                        {countFormatter.format(
                                            stats.totalStockUnits,
                                        )}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3 py-2">
                                    <dt className="text-xs text-admin-muted">
                                        Batches expiring within 6 months or
                                        already expired
                                    </dt>
                                    <dd className="text-sm font-semibold tabular-nums">
                                        {countFormatter.format(
                                            stats.expiringSoonCount,
                                        )}
                                    </dd>
                                </div>
                            </dl>
                        </section>
                    </div>
                </div>
            </div>
        </>
    );
}
