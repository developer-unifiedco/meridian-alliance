import { Head, Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';

type Props = {
    product: { id: number; name: string };
    warehouse: { id: number; name: string };
    today: string;
    variant: { id: number; name: string; sku: string };
    batches: {
        data: {
            id: number;
            batch_number: string;
            quantity: number;
            created_at: string | null;
            manufactured_at: string | null;
            expires_at: string | null;
        }[];
        total: number;
        current_page: number;
        last_page: number;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
};

const pageLink =
    'admin-glass-pill inline-flex min-h-9 items-center rounded-full px-4 text-sm font-medium';

export default function VariantBatches({
    product,
    variant,
    warehouse,
    today,
    batches,
}: Props) {
    return (
        <>
            <Head title={`Batches · ${variant.sku}`} />
            <section className="admin-glass-card space-y-5 p-4 text-admin-ink sm:p-6">
                <Link
                    href={`/admin/products/${product.id}`}
                    className="inline-flex min-h-9 items-center gap-2 text-sm font-medium text-admin-muted hover:text-admin-ink"
                >
                    <ArrowLeft aria-hidden="true" className="size-4" />
                    Back to product
                </Link>
                <header>
                    <h1 className="text-xl font-semibold">
                        Batches ({batches.total})
                    </h1>
                    <p className="mt-1 text-sm wrap-anywhere text-admin-muted">
                        {warehouse.name} · {product.name} · {variant.name} ·{' '}
                        {variant.sku}
                    </p>
                </header>
                {batches.data.length ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm tabular-nums">
                            <caption className="sr-only">
                                Batches for {variant.sku}, ordered by expiry
                            </caption>
                            <thead className="border-b border-admin-line text-xs text-admin-muted">
                                <tr>
                                    <th
                                        scope="col"
                                        className="py-2 pr-4 font-medium"
                                    >
                                        Batch number
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-2 py-2 font-medium"
                                    >
                                        Manufactured
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-2 py-2 font-medium"
                                    >
                                        Expires
                                    </th>
                                    <th
                                        scope="col"
                                        className="py-2 pl-2 text-right font-medium"
                                    >
                                        Units
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-admin-line">
                                {batches.data.map((batch) => (
                                    <tr key={batch.id}>
                                        <th
                                            scope="row"
                                            className="py-3 pr-4 font-semibold wrap-anywhere"
                                        >
                                            {batch.batch_number}
                                            {batch.created_at && (
                                                <span className="mt-1 block text-xs font-normal text-admin-muted">
                                                    Added{' '}
                                                    {batch.created_at.slice(
                                                        0,
                                                        10,
                                                    )}
                                                </span>
                                            )}
                                        </th>
                                        <td className="px-2 py-3 whitespace-nowrap">
                                            {batch.manufactured_at?.slice(
                                                0,
                                                10,
                                            ) ?? '—'}
                                        </td>
                                        <td className="px-2 py-3 whitespace-nowrap">
                                            {batch.expires_at?.slice(0, 10) ??
                                                'Missing expiry'}
                                            {batch.expires_at &&
                                                batch.expires_at.slice(0, 10) <
                                                    today && (
                                                    <span className="ml-2 font-medium text-admin-danger">
                                                        Expired
                                                    </span>
                                                )}
                                        </td>
                                        <td className="py-3 pl-2 text-right">
                                            {batch.quantity}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <p className="text-sm text-admin-muted">
                        No batches on this page.
                    </p>
                )}
                {batches.last_page > 1 && (
                    <nav
                        aria-label="Batch pages"
                        className="flex flex-wrap items-center justify-end gap-3 text-sm"
                    >
                        {batches.prev_page_url && (
                            <Link
                                className={pageLink}
                                href={batches.prev_page_url}
                            >
                                Previous
                            </Link>
                        )}
                        <span className="text-admin-muted">
                            Page {batches.current_page} of {batches.last_page}
                        </span>
                        {batches.next_page_url && (
                            <Link
                                className={pageLink}
                                href={batches.next_page_url}
                            >
                                Next
                            </Link>
                        )}
                    </nav>
                )}
            </section>
        </>
    );
}
