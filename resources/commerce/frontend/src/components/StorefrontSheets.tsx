import { ManagedMenu } from './ManagedMenu';
import type { ReactNode } from 'react';
import { NavbarLinks } from './NavbarLinks';
import { useStorefrontContent } from '../storefront-translation';
import { QuotePanel } from './QuotePanel';

export function StorefrontSheets({
    shopPage = false,
    onOpenSaved,
    accountControl,
}: {
    shopPage?: boolean;
    onOpenSaved?: () => void;
    accountControl?: ReactNode;
}) {
    const content = useStorefrontContent();
    const links = content?.pages?.navigation.links ?? content?.defaultNavigationLinks ?? [];
    return (
        <>
            <dialog
                id="search-panel"
                data-storefront-translate=""
                className="sheet search-sheet"
                aria-labelledby="search-heading"
            >
                <div className="sheet-content">
                    <div className="sheet-heading">
                        <h2 id="search-heading">Search products</h2>
                        <button
                            type="button"
                            className="icon-button"
                            data-close=""
                            aria-label="Close search"
                        >
                            <svg className="icon" aria-hidden="true">
                                <use href="#icon-close"></use>
                            </svg>
                        </button>
                    </div>
                    <label htmlFor="product-search" className="sr-only">
                        Search by product, brand or item code
                    </label>
                    <input
                        id="product-search"
                        type="search"
                        autoComplete="off"
                        placeholder="Search by product, brand or item code…"
                    />
                    <p
                        id="search-summary"
                        className="search-summary"
                        aria-live="polite"
                    ></p>
                    <ul id="search-results"></ul>
                </div>
            </dialog>

            <dialog
                id="product-panel"
                data-storefront-translate=""
                className="sheet product-sheet"
                aria-labelledby="product-heading"
            >
                <div className="sheet-content">
                    <div className="sheet-heading">
                        <h2 id="product-heading">Product details</h2>
                        <button
                            type="button"
                            className="icon-button"
                            data-close=""
                            aria-label="Close product details"
                        >
                            <svg className="icon" aria-hidden="true">
                                <use href="#icon-close"></use>
                            </svg>
                        </button>
                    </div>
                    <div id="product-detail"></div>
                    <a
                        id="full-product-link"
                        className="button button-outline w-full"
                        hidden
                    >
                        View Full Product Details
                    </a>
                    <button
                        type="button"
                        className="button button-navy w-full"
                        data-add-detail=""
                        hidden
                    >
                        <span>Add to quote</span>
                    </button>
                    <button
                        type="button"
                        className="text-link detail-quote"
                        data-open="quote"
                        hidden
                    >
                        View quote list
                    </button>
                </div>
            </dialog>

            <QuotePanel />

            <dialog
                id="mobile-panel"
                className="sheet mobile-sheet"
                aria-labelledby="mobile-heading"
                data-storefront-translate=""
            >
                <div className="sheet-content">
                    <div className="sheet-heading">
                        <h2 id="mobile-heading">Menu</h2>
                        <button
                            type="button"
                            className="icon-button"
                            data-close=""
                            aria-label="Close menu"
                        >
                            <svg className="icon" aria-hidden="true">
                                <use href="#icon-close"></use>
                            </svg>
                        </button>
                    </div>
                    <nav
                        aria-label="Mobile navigation"
                        data-page-section="navigation"
                    >
                        <div className="mobile-navigation">
                            <button
                                type="button"
                                className="mobile-nav-search"
                                data-open="search"
                                aria-haspopup="dialog"
                            >
                                Search products
                            </button>
                            <NavbarLinks links={links} language={content?.language} shopPage={shopPage} />
                            {content && <ManagedMenu tabs={content.megaMenu} language={content.language} mobile />}
                            <button type="button" data-open="quote" aria-haspopup="dialog">
                                Quote list
                            </button>
                        </div>
                        <div className="mobile-navigation mobile-info">
                            <h3>Info</h3>
                            <a href="/#about">About us</a>
                            <a href="/checkout">Shopping bag</a>
                            {accountControl ?? <a href="/storefront/account">Account</a>}
                            {onOpenSaved ? (
                                <button
                                    type="button"
                                    data-close=""
                                    onClick={onOpenSaved}
                                >
                                    Saved products
                                </button>
                            ) : <a href="/products#saved-products">Saved products</a>}
                            <a href="/wholesale#wholesale">Contact</a>
                            <a href="/#faq">FAQ</a>
                        </div>
                    </nav>
                </div>
            </dialog>
        </>
    );
}
