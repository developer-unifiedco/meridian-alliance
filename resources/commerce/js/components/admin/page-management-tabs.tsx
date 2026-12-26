import { Link } from '@inertiajs/react';
import type { PageKey } from '@/data/page-management';

const pages: { page: PageKey | 'mega-menu'; title: string; href: string }[] = [
    { page: 'home', title: 'Home page', href: '/admin/page-management/home' },
    {
        page: 'navigation',
        title: 'Navbar',
        href: '/admin/page-management/navigation',
    },
    { page: 'mega-menu', title: 'Mega menu', href: '/admin/mega-menu' },
    { page: 'shop', title: 'Shop All', href: '/admin/page-management/shop' },
];

export function PageManagementTabs({
    current,
    dirty,
}: {
    current: PageKey | 'mega-menu';
    dirty: boolean;
}) {
    return (
        <nav aria-label="Page management" className="flex flex-wrap gap-1.5">
            {pages.map(({ page, href, title }) => (
                <Link
                    key={page}
                    href={href}
                    aria-current={current === page ? 'page' : undefined}
                    onClick={(event) => {
                        if (
                            dirty &&
                            current !== page &&
                            !window.confirm(
                                'Leave this page and discard your unpublished changes?',
                            )
                        )
                            event.preventDefault();
                    }}
                    className={`inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium ${current === page ? 'bg-admin-selected text-admin-on-selected' : 'text-admin-muted hover:bg-admin-ink/10 hover:text-admin-ink'}`}
                >
                    {title}
                </Link>
            ))}
        </nav>
    );
}
