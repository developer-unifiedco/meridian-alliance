import { Form, Head, Link } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import { ChevronRight, Search } from 'lucide-react';
import {
    AdminPagination,
    type AdminPage,
} from '@/components/admin/admin-pagination';
import { useOrderUpdates } from '@/hooks/use-order-updates';

type Customer = {
    id: number;
    name: string;
    email: string;
    phone: string | null;
    orders_count: number;
    addresses_count: number;
};

export default function AdminCustomers({
    customers,
    filters,
}: {
    customers: AdminPage<Customer>;
    filters: { search: string };
}) {
    useOrderUpdates('customers');
    const listQuery = new URLSearchParams();
    if (filters.search) listQuery.set('search', filters.search);
    if (customers.current_page > 1)
        listQuery.set('page', String(customers.current_page));
    const detailQuery = listQuery.size ? `?${listQuery}` : '';

    return (
        <>
            <Head title="Customers" />
            <div className="flex flex-col gap-4">
                <header className="admin-glass-card flex flex-wrap items-center justify-between gap-4 p-4">
                    <div>
                        <h1 className="text-lg font-semibold text-admin-ink">
                            Customers
                        </h1>
                        <p className="mt-1 text-sm text-admin-muted tabular-nums">
                            {customers.total}{' '}
                            {customers.total === 1 ? 'customer' : 'customers'}
                        </p>
                    </div>
                    <Form
                        action="/admin/customers"
                        method="get"
                        role="search"
                        aria-label="Customer search"
                        options={{ replace: true }}
                        className="flex w-full min-w-0 items-center gap-2 sm:w-auto"
                    >
                        {({ processing }) => (
                            <>
                                <div className="admin-glass-input flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-3 focus-field sm:w-64">
                                    <Search
                                        aria-hidden="true"
                                        className="size-4 shrink-0 text-admin-muted"
                                    />
                                    <Input
                                        key={filters.search}
                                        type="search"
                                        name="search"
                                        aria-label="Search by name, email or phone"
                                        autoComplete="off"
                                        defaultValue={filters.search}
                                        placeholder="Name, email or phone…"
                                        className="w-full min-w-0 bg-transparent text-sm text-admin-ink outline-none placeholder:text-admin-muted"
                                    />
                                </div>
                                <Button
                                    type="submit"
                                    disabled={processing}
                                    className="admin-btn-primary min-h-11 rounded-xl px-3 text-sm font-semibold enabled:hover:brightness-95 disabled:opacity-60"
                                >
                                    {processing ? 'Searching…' : 'Search'}
                                </Button>
                            </>
                        )}
                    </Form>
                </header>

                <div className="admin-glass-card min-w-0 overflow-hidden">
                    {customers.data.length ? (
                        <table className="w-full text-left text-sm">
                            <caption className="sr-only">
                                Registered customers
                            </caption>
                            <thead className="border-b border-admin-line text-xs text-admin-muted">
                                <tr>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 font-medium"
                                    >
                                        Customer
                                    </th>
                                    <th
                                        scope="col"
                                        className="hidden px-3 py-3 font-medium sm:table-cell"
                                    >
                                        Phone
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-3 py-3 text-right font-medium"
                                    >
                                        Orders
                                    </th>
                                    <th
                                        scope="col"
                                        className="hidden px-3 py-3 text-right font-medium md:table-cell"
                                    >
                                        Saved addresses
                                    </th>
                                    <th scope="col" className="w-10 px-2 py-3">
                                        <span className="sr-only">
                                            Open customer
                                        </span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-admin-line">
                                {customers.data.map((customer) => (
                                    <tr
                                        key={customer.id}
                                        className="group relative focus-within:bg-admin-ink/10 hover:bg-admin-ink/8 motion-safe:transition-colors"
                                    >
                                        <th
                                            scope="row"
                                            className="min-w-0 px-4 py-3 text-left font-normal"
                                        >
                                            <Link
                                                href={`/admin/customers/${customer.id}${detailQuery}`}
                                                className="rounded-sm font-semibold wrap-anywhere text-admin-ink group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0"
                                            >
                                                {customer.name}
                                            </Link>
                                            <p className="mt-1 text-xs wrap-anywhere text-admin-muted">
                                                {customer.email}
                                            </p>
                                            {customer.phone && (
                                                <p className="mt-1 text-xs wrap-anywhere text-admin-muted sm:hidden">
                                                    {customer.phone}
                                                </p>
                                            )}
                                        </th>
                                        <td className="hidden px-3 py-3 wrap-anywhere text-admin-muted sm:table-cell">
                                            {customer.phone || '—'}
                                        </td>
                                        <td className="px-3 py-3 text-right text-admin-ink tabular-nums">
                                            {customer.orders_count}
                                        </td>
                                        <td className="hidden px-3 py-3 text-right text-admin-ink tabular-nums md:table-cell">
                                            {customer.addresses_count}
                                        </td>
                                        <td className="py-3 pr-3 pl-1 text-admin-muted">
                                            <ChevronRight
                                                aria-hidden="true"
                                                className="size-4"
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <div className="space-y-2 p-6 text-sm text-admin-muted">
                            <p>
                                {filters.search
                                    ? 'No customers match your search.'
                                    : 'No customers have registered yet.'}
                            </p>
                            {filters.search && (
                                <Link
                                    href="/admin/customers"
                                    className="rounded-sm font-medium text-admin-ink underline underline-offset-4"
                                >
                                    Clear search
                                </Link>
                            )}
                        </div>
                    )}
                    <AdminPagination page={customers} label="Customer pages" />
                </div>
            </div>
        </>
    );
}
