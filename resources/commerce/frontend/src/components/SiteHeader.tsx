import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { defaultPages } from '../../../js/data/page-management';
import { Announcement } from './Announcement';
import { StorefrontLanguagePicker } from './StorefrontLanguage';
import { ManagedMenu } from './ManagedMenu';
import { NavbarLinks } from './NavbarLinks';
import { useStorefrontContent } from '../storefront-translation';
import './site-header.css';

function HeaderBag({ count, onOpen }: { count: number; onOpen?: () => void }) {
    const label = `Shopping bag, ${count} ${count === 1 ? 'item' : 'items'}`;
    const content = (
        <>
            <svg className="icon" aria-hidden="true">
                <use href="#icon-bag" />
            </svg>
            {count > 0 && (
                <span className="count-badge" aria-hidden="true">
                    {count}
                </span>
            )}
        </>
    );

    return onOpen ? (
        <button
            type="button"
            className="icon-button"
            aria-label={label}
            aria-haspopup="dialog"
            onClick={onOpen}
        >
            {content}
        </button>
    ) : (
        <a href="/checkout" className="icon-button" aria-label={label}>
            {content}
        </a>
    );
}

export function SiteHeader({
    shopPage = false,
    announcementHref = '/wholesale',
    countryControl,
    accountControl,
    bagCount = 0,
    onOpenBag,
}: {
    shopPage?: boolean;
    announcementHref?: string;
    countryControl?: ReactNode;
    accountControl?: ReactNode;
    bagCount?: number;
    onOpenBag?: () => void;
}) {
    const content = useStorefrontContent();
    const fixed = content?.pages?.home.fixed ?? defaultPages.home.fixed;
    const links = content?.pages?.navigation.links ?? content?.defaultNavigationLinks ?? [];
    const managed = links.length > 0 || Boolean(content?.megaMenu.length);
    const navigation = useRef<HTMLElement>(null);

    useLayoutEffect(() => {
        const nav = navigation.current;
        if (!managed || !nav) return;
        function fit() {
            if (!nav || nav.clientWidth === 0) return;
            const items = Array.from(nav.children);
            const gap = parseFloat(getComputedStyle(nav).columnGap) || 0;
            const selected = items.find((item) => item.hasAttribute('data-preview-tab'));
            items.forEach((item) => item.removeAttribute('data-overflow-tab'));
            const sizes = items.map((item) => item.getBoundingClientRect().width);
            let available = nav.clientWidth - (selected ? sizes[items.indexOf(selected)] + gap : 0);
            items.forEach((item, index) => {
                if (item === selected || sizes[index] === 0) return;
                const fits = sizes[index] <= available;
                if (fits) available -= sizes[index] + gap;
                item.toggleAttribute('data-overflow-tab', !fits);
            });
        }
        const resize = new ResizeObserver(fit);
        resize.observe(nav);
        const text = new MutationObserver(fit);
        text.observe(nav, {
            childList: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['data-preview-tab'],
            subtree: true,
        });
        void document.fonts?.ready.then(fit);
        fit();
        return () => {
            resize.disconnect();
            text.disconnect();
            Array.from(nav.children).forEach((item) => item.removeAttribute('data-overflow-tab'));
        };
    }, [managed]);
    const navbar = (
        <header
            className="site-header"
            data-storefront-translate=""
            data-page-section="navigation"
            data-managed-menu={managed || undefined}
        >
            <div className="page-width header-main">
                <a
                    className="header-logo"
                    href="/"
                    aria-label="Meridian Alliance home"
                    translate="no"
                >
                    <img
                        className="logo-symbol"
                        src="/meridian-assets/assets/meridian-logo.svg#symbol"
                        width="42"
                        height="24"
                        alt=""
                    />
                    <img
                        className="logo-wordmark"
                        src="/meridian-assets/assets/meridian-logo.svg#wordmark"
                        width="133"
                        height="11"
                        alt="Meridian Alliance"
                    />
                </a>
                <nav ref={navigation} className="main-nav" aria-label="Main navigation">
                    <NavbarLinks links={links} language={content?.language} shopPage={shopPage} />
                    {content && <ManagedMenu tabs={content.megaMenu} language={content.language} />}
                </nav>
                <div className="header-actions">
                    {countryControl}
                    <StorefrontLanguagePicker />
                    <button
                        type="button"
                        className="icon-button"
                        data-open="search"
                        aria-label="Search products"
                        aria-haspopup="dialog"
                    >
                        <svg className="icon" aria-hidden="true">
                            <use href="#icon-search"></use>
                        </svg>
                    </button>
                    <div className="header-account">
                        {accountControl ?? (
                            <a
                                href="/storefront/account"
                                className="icon-button"
                                aria-label="Customer account"
                            >
                                <svg className="icon" aria-hidden="true">
                                    <use href="#icon-user" />
                                </svg>
                            </a>
                        )}
                    </div>
                    <HeaderBag count={bagCount} onOpen={onOpenBag} />
                    <button
                        type="button"
                        className="icon-button mobile-menu-toggle"
                        data-open="menu"
                        aria-label="Menu"
                        aria-haspopup="dialog"
                    >
                        <svg className="icon" aria-hidden="true">
                            <use href="#icon-menu"></use>
                        </svg>
                    </button>
                </div>
            </div>
        </header>
    );

    return (
        <>
            <div data-page-section="announcement">
                {fixed.find(({ id }) => id === 'announcement')?.visible !== false && (
                    <Announcement wholesaleHref={announcementHref} />
                )}
            </div>
            {navbar}
        </>
    );
}
