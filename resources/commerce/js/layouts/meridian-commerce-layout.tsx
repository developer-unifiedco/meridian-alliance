import '../storefront/commerce-theme.css';
import '../../css/meridian-commerce.css';
import '../../css/meridian-forms.css';
import '../../frontend/src/components/wholesale.css';
import { CookiePreferences } from '@/components/storefront/cookie-preferences';
import { openCookiePreferences } from '@/storefront/activity';
import type { ShoppingProduct } from '@/data/catalogue';
import { Link, router, usePage } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { SiteHeader } from '../../frontend/src/components/SiteHeader';
import { StorefrontSheets } from '../../frontend/src/components/StorefrontSheets';
import { IconSprite } from '../../frontend/src/components/IconSprite';
import { catalogue } from '../../frontend/src/catalogue';
import { initializeStorefront } from '../../frontend/src/storefront-interactions.js';
import { loadWholesale } from '../../frontend/src/wholesale';
import { CustomerMenu } from '@/components/storefront/customer-menu';
import { ShoppingCountry } from '@/components/storefront/shopping-country';
import { StorefrontChat } from '@/components/storefront/storefront-chat';
import { StorefrontProvider, useStorefront } from '@/hooks/use-storefront';

const StorefrontDialogs = lazy(() =>
    import('@/components/storefront/storefront-dialogs').then(({ StorefrontDialogs }) => ({
        default: StorefrontDialogs,
    })),
);

function CommerceShell({ children }: { children: ReactNode }) {
    const {
        props: { auth, chatbot, shoppingCountry, product, unreadNotifications },
        url,
        component,
    } = usePage<{ product?: ShoppingProduct; shoppingCountry?: { current?: { code: string } }; unreadNotifications?: number }>();
    const { bagCount, openBag, openWishlist, openInfo } = useStorefront();
    const shell = useRef<HTMLDivElement>(null);
    const accountMenu = (row = false) => auth.user ? (
        <CustomerMenu
            row={row}
            unreadNotifications={unreadNotifications}
            renderLink={(href) => href.includes('#') ? <a href={href} /> : <Link href={href} />}
            onLogout={() => router.post('/logout', {}, {
                onSuccess: () => {
                    router.flushAll();
                    router.clearHistory();
                },
            })}
        />
    ) : undefined;

    useEffect(() => {
        if (!shell.current) return;
        const cleanup = initializeStorefront(catalogue, false, {
            root: shell.current,
            retail: true,
        });
        void loadWholesale();
        return cleanup;
    }, []);

    useEffect(() => {
        if (window.location.hash !== '#saved-products') return;
        const frame = window.requestAnimationFrame(openWishlist);
        return () => window.cancelAnimationFrame(frame);
    }, [url, openWishlist]);

    return (
        <div className="meridian-commerce storefront-chrome" ref={shell}>
            <IconSprite />
            <a href="#main" className="meridian-skip">
                Skip to content
            </a>
            <SiteHeader
                countryControl={<ShoppingCountry header locked={component === 'checkout'} />}
                accountControl={accountMenu()}
                bagCount={bagCount}
                onOpenBag={openBag}
            />
            <div className="meridian-commerce-content nm-storefront" data-storefront-translate="">{children}</div>
            <footer className="meridian-commerce-footer" data-storefront-translate="">
                <div className="meridian-commerce-wrap">
                    <a href="/" className="meridian-footer-home">
                        Meridian Alliance
                    </a>
                    <nav aria-label="Shopping help">
                        <Link href="/my-orders">My orders</Link>
                        <Link href="/checkout">Shopping bag</Link>
                        <Button onClick={openWishlist} aria-haspopup="dialog">
                            Saved products
                        </Button>
                        <Link href="/my-support">Support</Link>
                        <Button onClick={() => openInfo('policies')}>Delivery and returns</Button>
                        <Button onClick={() => openInfo('privacy')}>Privacy</Button>
                        <Button onClick={openCookiePreferences}>Cookie preferences</Button>
                    </nav>
                </div>
            </footer>
            <div className="meridian-shared-sheets">
                <StorefrontSheets
                    onOpenSaved={openWishlist}
                    accountControl={accountMenu(true)}
                />
                <p id="feedback" className="sr-only" role="status" />
            </div>
            <div className="nm-storefront">
                <Suspense fallback={null}>
                    <StorefrontDialogs />
                </Suspense>
            </div>
            <CookiePreferences path={url} market={shoppingCountry?.current?.code} product={component === 'product-details' ? product?.id : undefined} />
            <StorefrontChat config={chatbot && { ...chatbot, scope: auth.storefrontChatScope }} />
        </div>
    );
}

export default function MeridianCommerceLayout({ children }: { children: ReactNode }) {
    return (
        <StorefrontProvider>
            <CommerceShell>{children}</CommerceShell>
        </StorefrontProvider>
    );
}
