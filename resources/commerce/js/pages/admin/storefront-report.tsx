import { Head, router } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { useState } from 'react';

type Filters = { from: string; to: string };
type Row = {
    country: string;
    visitors: number;
    registrations: number;
    abandoned: number;
    orders: number;
    views: number;
    searches: number;
};
type Props = {
    filters: Filters;
    rows: Row[];
    country: { code: string; name: string };
    errors: Record<string, string>;
};
const columns = [
    'Visitors',
    'Registrations',
    'Abandoned carts',
    'Orders',
    'Product views',
    'Searches',
];
const number = new Intl.NumberFormat('en');

function Report({ filters, rows, country, errors }: Props) {
    const [selection, setSelection] = useState(filters);
    const query = new URLSearchParams(filters).toString();

    return (
        <main className="cms-admin grid gap-5">
            <Head title="Country reports" />
            <header className="cms-toolbar">
                <div>
                    <h1>Country reports</h1>
                    <p className="mt-1 text-sm text-admin-muted">{country.name}</p>
                </div>
            </header>
            <form
                className="cms-panel grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3"
                onSubmit={(event) => {
                    event.preventDefault();
                    router.get('/admin/reports', selection, { preserveScroll: true });
                }}
            >
                <label>
                    From (UTC)
                    <input
                        required
                        type="date"
                        className="admin-glass-input block min-h-11 w-full rounded-lg px-3"
                        value={selection.from}
                        onChange={(event) =>
                            setSelection({ ...selection, from: event.target.value })
                        }
                    />
                </label>
                <label>
                    Through (UTC)
                    <input
                        required
                        type="date"
                        className="admin-glass-input block min-h-11 w-full rounded-lg px-3"
                        value={selection.to}
                        onChange={(event) => setSelection({ ...selection, to: event.target.value })}
                    />
                </label>
                <Button
                    type="submit"
                    className="admin-glass-input min-h-11 rounded-lg px-4 font-semibold"
                >
                    Apply filters
                </Button>
                {Object.values(errors ?? {}).map((error, index) => (
                    <p role="alert" className="text-admin-danger" key={index}>
                        {error}
                    </p>
                ))}
            </form>
            <section className="cms-panel grid gap-3" aria-labelledby="report-title">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="report-title">Storefront activity</h2>
                    <a
                        className="admin-glass-input inline-flex min-h-11 items-center rounded-lg px-4 font-semibold"
                        href={`/admin/reports/export?${query}`}
                        download
                    >
                        Export Excel
                    </a>
                </div>
                <div
                    className="overflow-x-auto"
                    tabIndex={0}
                    role="region"
                    aria-label="Scrollable country report"
                >
                    <table className="w-full text-sm">
                        <thead>
                            <tr>
                                <th scope="col" className="p-2 text-left">
                                    Country
                                </th>
                                {columns.map((column) => (
                                    <th scope="col" className="p-2 text-right" key={column}>
                                        {column}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr className="border-t" key={row.country}>
                                    <th scope="row" className="p-2 text-left">
                                        {row.country}
                                    </th>
                                    {[
                                        row.visitors,
                                        row.registrations,
                                        row.abandoned,
                                        row.orders,
                                        row.views,
                                        row.searches,
                                    ].map((value, index) => (
                                        <td
                                            className="p-2 text-right tabular-nums"
                                            key={columns[index]}
                                        >
                                            {number.format(value)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="max-w-3xl text-sm text-admin-muted">
                    Visitors are distinct browsers that allowed analytics. Abandoned carts are
                    nonempty carts last updated in the selected period and inactive for at least 24
                    hours. Orders exclude checkouts awaiting payment.
                </p>
            </section>
        </main>
    );
}

export default function StorefrontReport(props: Props) {
    return <Report key={JSON.stringify(props.filters)} {...props} />;
}
