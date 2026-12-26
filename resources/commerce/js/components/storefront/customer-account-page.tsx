import { Head, Link } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import type { ReactNode } from 'react';
import { useStorefront } from '@/hooks/use-storefront';

export function CustomerAccountPage({
    active,
    title = { profile: 'My profile', orders: 'My orders', support: 'Customer support' }[active],
    className = '',
    action,
    onBeforeNavigate,
    children,
}: {
    active: 'profile' | 'orders' | 'support';
    title?: string;
    className?: string;
    action?: ReactNode;
    onBeforeNavigate?: () => boolean;
    children: ReactNode;
}) {
    const { openWishlist } = useStorefront();

    return (
        <main id="main" tabIndex={-1} className={`meridian-account-page ${className}`}>
            <Head title={title} />
            <div className="meridian-account-shell">
                <header className="meridian-account-heading">
                    <h1>{title}</h1>
                    {action}
                </header>
                <div className="meridian-account-layout">
                    <nav className="meridian-account-nav" aria-label="My account">
                        <Link
                            href="/my-profile"
                            aria-current={active === 'profile' ? 'page' : undefined}
                            onBefore={onBeforeNavigate}
                        >
                            My profile
                        </Link>
                        <Link
                            href="/my-orders"
                            aria-current={active === 'orders' ? 'page' : undefined}
                            onBefore={onBeforeNavigate}
                        >
                            My orders
                        </Link>
                        <Button type="button" onClick={openWishlist} aria-haspopup="dialog">
                            Saved items
                        </Button>
                        <Link
                            href="/my-support"
                            aria-current={active === 'support' ? 'page' : undefined}
                            onBefore={onBeforeNavigate}
                        >
                            Support
                        </Link>
                    </nav>
                    {children}
                </div>
            </div>
        </main>
    );
}
