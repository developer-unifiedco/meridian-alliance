import { Link } from '@inertiajs/react';

export type AdminPage<T> = {
    data: T[];
    total: number;
    current_page: number;
    last_page: number;
    prev_page_url: string | null;
    next_page_url: string | null;
};

const pageLink =
    'admin-glass-pill inline-flex min-h-10 items-center rounded-xl px-3 text-sm text-admin-ink';

export function AdminPagination({
    page,
    label,
}: {
    page: AdminPage<unknown>;
    label: string;
}) {
    if (!page.prev_page_url && !page.next_page_url) return null;

    return (
        <nav
            aria-label={label}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-line px-4 py-3"
        >
            <p className="text-xs text-admin-muted tabular-nums">
                Page {page.current_page} of {page.last_page}
            </p>
            <div className="flex flex-wrap gap-2">
                {page.prev_page_url && (
                    <Link
                        href={page.prev_page_url}
                        preserveScroll
                        className={pageLink}
                    >
                        Previous
                    </Link>
                )}
                {page.next_page_url && (
                    <Link
                        href={page.next_page_url}
                        preserveScroll
                        className={pageLink}
                    >
                        Next
                    </Link>
                )}
            </div>
        </nav>
    );
}
