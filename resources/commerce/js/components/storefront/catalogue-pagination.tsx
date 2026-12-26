import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export type CataloguePages = {
    current_page: number;
    last_page: number;
    prev_page_url: string | null;
    next_page_url: string | null;
};

function visiblePageNumbers(current: number, last: number) {
    if (last <= 5) {
        return Array.from({ length: last }, (_, index) => index + 1);
    }
    if (current <= 3) return [1, 2, 3, 4, last];
    if (current >= last - 2) return [1, last - 3, last - 2, last - 1, last];

    return [1, current - 1, current, current + 1, last];
}

export function CataloguePagination({
    pages,
    label,
    anchor = '',
    pageUrl,
}: {
    pages: CataloguePages;
    label: string;
    anchor?: string;
    pageUrl?: (page: number) => string;
}) {
    const { current_page: current, last_page: last } = pages;
    const adjacentUrl = pages.next_page_url ?? pages.prev_page_url;
    if (last <= 1 || (!adjacentUrl && !pageUrl)) return null;

    function href(page: number) {
        if (pageUrl) return pageUrl(page) + anchor;

        const url = new URL(adjacentUrl!, 'https://storefront.invalid');
        url.searchParams.set('page', String(page));
        return url.pathname + url.search + (anchor || url.hash);
    }

    const numbers = visiblePageNumbers(current, last);

    return (
        <nav className="catalogue-pagination" aria-label={label}>
            {current > 1 ? (
                <Link
                    className="catalogue-page-arrow"
                    aria-label="Previous page"
                    rel="prev"
                    href={href(current - 1)}
                >
                    <ChevronLeft aria-hidden="true" />
                </Link>
            ) : (
                <span className="catalogue-page-arrow" aria-hidden="true">
                    <ChevronLeft />
                </span>
            )}

            {numbers.map((page, index) => (
                <PageNumber
                    key={page}
                    page={page}
                    href={href(page)}
                    current={page === current}
                    showGap={index > 0 && page - numbers[index - 1] > 1}
                />
            ))}

            {current < last ? (
                <Link
                    className="catalogue-page-arrow"
                    aria-label="Next page"
                    rel="next"
                    href={href(current + 1)}
                >
                    <ChevronRight aria-hidden="true" />
                </Link>
            ) : (
                <span className="catalogue-page-arrow" aria-hidden="true">
                    <ChevronRight />
                </span>
            )}
        </nav>
    );
}

function PageNumber({
    page,
    href,
    current,
    showGap,
}: {
    page: number;
    href: string;
    current: boolean;
    showGap: boolean;
}) {
    return (
        <>
            {showGap && <span aria-hidden="true">…</span>}
            <Link
                className="catalogue-page-number"
                href={href}
                aria-label={`Page ${page}`}
                aria-current={current ? 'page' : undefined}
            >
                {page}
            </Link>
        </>
    );
}
