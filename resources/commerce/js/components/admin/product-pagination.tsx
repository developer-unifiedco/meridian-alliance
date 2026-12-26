import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export type ProductPaginationData = {
    from: number | null;
    to: number | null;
    total: number;
    links: { url: string | null; label: string; active: boolean }[];
};

const pageControl =
    'inline-flex size-9 items-center justify-center rounded-xl text-[13px] tabular-nums';

export function ProductPagination({ page }: { page: ProductPaginationData }) {
    return (
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 pt-4">
            <span className="text-sm font-medium text-admin-muted tabular-nums">
                Showing{' '}
                <strong className="font-semibold text-admin-ink">
                    {page.from ?? 0}–{page.to ?? 0}
                </strong>{' '}
                of{' '}
                <strong className="font-semibold text-admin-ink">
                    {page.total}
                </strong>{' '}
                products
            </span>
            <nav
                aria-label="Product pages"
                className="flex flex-wrap items-center gap-1.5"
            >
                {page.links.map((link, index) => {
                    const previous = index === 0;
                    const next = index === page.links.length - 1;
                    const label = previous
                        ? 'Previous page'
                        : next
                          ? 'Next page'
                          : `Page ${link.label}`;
                    const content = previous ? (
                        <ChevronLeft aria-hidden="true" className="size-4" />
                    ) : next ? (
                        <ChevronRight aria-hidden="true" className="size-4" />
                    ) : (
                        link.label
                    );
                    return link.url ? (
                        <Link
                            key={label}
                            href={link.url}
                            preserveScroll
                            aria-label={label}
                            aria-current={link.active ? 'page' : undefined}
                            className={`${pageControl} ${link.active ? 'bg-admin-selected font-semibold text-admin-on-selected shadow-sm' : 'text-admin-muted hover:bg-admin-ink/12 hover:text-admin-ink'}`}
                        >
                            {content}
                        </Link>
                    ) : (
                        <span
                            key={`${label}-${index}`}
                            aria-hidden="true"
                            className={`${pageControl} text-admin-subtle`}
                        >
                            {content}
                        </span>
                    );
                })}
            </nav>
        </footer>
    );
}
