import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

export function StorefrontAnchor({
    isProductsPage,
    hash,
    className,
    children,
    onClick,
}: {
    isProductsPage: boolean;
    hash: string;
    className?: string;
    children: ReactNode;
    onClick?: () => void;
}) {
    if (isProductsPage) {
        return (
            <Link href={`/${hash}`} className={className} onClick={onClick}>
                {children}
            </Link>
        );
    }

    return (
        <a href={hash} className={className} onClick={onClick}>
            {children}
        </a>
    );
}

export function ArrowIcon({
    className = 'arrow-icon',
}: {
    className?: string;
}) {
    return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 19 19 5M5 5h14v14" />
        </svg>
    );
}

export function LineArrowIcon({ className }: { className?: string }) {
    return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14m-6-6 6 6-6 6" />
        </svg>
    );
}

export function MenuArrowIcon() {
    return (
        <svg className="menu-link-arrow" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14m-5-5 5 5-5 5" />
        </svg>
    );
}

export function ChevronIcon() {
    return (
        <svg className="nav-chevron" viewBox="0 0 20 20" aria-hidden="true">
            <path d="m6 8 4 4 4-4" />
        </svg>
    );
}

export function WishlistHeartIcon() {
    return (
        <svg
            className="wishlist-heart"
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
        >
            <path d="M12 20.3c-.2 0-.4-.1-.6-.2l-7-6.8C.1 9.1 2.8 3.8 7.1 3.8c2 0 3.7 1 4.9 2.6 1.2-1.6 2.9-2.6 4.9-2.6 4.3 0 7 5.3 2.7 9.5l-7 6.8c-.2.1-.4.2-.6.2Z" />
        </svg>
    );
}

export function SearchIcon() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 4.5 4.5" />
        </svg>
    );
}

export function BagIcon() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 7h14l1 14H4L5 7Z M9 8V6a3 3 0 0 1 6 0v2" />
        </svg>
    );
}
