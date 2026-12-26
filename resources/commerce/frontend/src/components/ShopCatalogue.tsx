import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ChoiceDropdown, type Choice } from '../../../js/components/choice-dropdown';
import { CatalogueSort } from '../../../js/components/storefront/catalogue-sort';
import { defaultPages, localText } from '../../../js/data/page-management';
import { trackActivity } from '../../../js/storefront/activity';
import { useWishlistKeys } from '../../../js/storefront/wishlist-storage';
import { legacyShopCategories, readShopLocation, shopCategoryChoices, type ShopFilters, type ShopPage } from '../shopCatalogue';
import { useStorefrontContent } from '../storefront-translation';
import { ShopProductCard } from './ProductRails';
import './shop-catalogue.css';

function linkedOptions(
    records: (Choice & { slug: string; name?: string })[],
    selected: string,
    first: Choice[],
) {
    const current = records.find(({ value, slug, name, label }) => [value, slug, name, label].includes(selected));
    if (current && !first.some(({ value }) => value === selected)) {
        return [...first, ...records.map((record) => record === current ? { ...record, value: selected } : record)];
    }
    return [...first, ...records];
}

function pageUrl(page: number) {
    const url = new URL(window.location.href);
    if (page > 1) url.searchParams.set('page', String(page));
    else url.searchParams.delete('page');
    if (url.hash !== '#saved-products') url.hash = 'shop-listing';
    return url;
}

export function ShopCatalogue({ search, countryCode, preview = false }: {
    search: string;
    countryCode?: string;
    preview?: boolean;
}) {
    const content = useStorefrontContent();
    const language = content?.language ?? 'en';
    const arabic = language === 'ar';
    const number = new Intl.NumberFormat(language);
    const wishKeys = useWishlistKeys();
    const settings = content?.pages?.shop ?? defaultPages.shop;
    const [location, setLocation] = useState(() => readShopLocation(search));
    const [savedOnly, setSavedOnly] = useState(() => window.location.hash === '#saved-products');
    const [debounceSearch, setDebounceSearch] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<ShopPage>();
    const [settledKey, setSettledKey] = useState('');
    const [failedKey, setFailedKey] = useState('');
    const selected = location.filters;
    const filters = {
        q: settings.filters.includes('q') ? selected.q : '',
        collection: settings.collections === null || settings.collections.includes(selected.collection)
            ? selected.collection
            : '',
        category: settings.filters.includes('category') ? selected.category : '',
        brand: settings.filters.includes('brand') ? selected.brand : '',
        sort: settings.filters.includes('sort') ? selected.sort : '',
    };
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
        if (value.trim()) query.set(key, value.trim());
    }
    if (location.page > 1) query.set('page', String(location.page));
    if (preview) query.set('lang', language);
    const searchParams = query.toString();
    const savedBody = savedOnly ? JSON.stringify({ saved: wishKeys }) : undefined;
    const requestKey = JSON.stringify([searchParams, countryCode, savedBody, attempt]);
    const failed = failedKey === requestKey;
    const loading = !failed && settledKey !== requestKey;
    const collections = (result?.collections ?? []).filter(({ id }) => settings.collections === null || settings.collections.includes(id));
    const isFiltered = savedOnly || Object.values(filters).some((value) => value.trim());
    const searchInput = useRef<HTMLInputElement>(null);
    const listing = useRef<HTMLElement>(null);
    const collectionRow = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const row = collectionRow.current;
        const active = row?.querySelector('.shop-collection:is([aria-pressed="true"], [aria-current])');
        if (!row || !active || row.scrollWidth <= row.clientWidth) return;

        const viewport = row.getBoundingClientRect();
        const chip = active.getBoundingClientRect();
        if (chip.left < viewport.left) row.scrollBy({ left: chip.left - viewport.left - 3 });
        else if (chip.right > viewport.right) row.scrollBy({ left: chip.right - viewport.right + 3 });
    }, [filters.collection, savedOnly, collections.length]);

    useEffect(() => {
        const controller = new AbortController();

        async function load() {
            try {
                const headers = { Accept: 'application/json', ...(savedBody ? { 'Content-Type': 'application/json' } : {}) };
                const response = await fetch('/api/storefront/shop?' + searchParams, {
                    headers,
                    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
                    method: savedBody ? 'POST' : 'GET',
                    body: savedBody,
                });
                if (!response.ok) throw new Error('Could not load products.');
                const page: ShopPage = await response.json();
                if (controller.signal.aborted) return;

                setResult(page);
                setSettledKey(requestKey);
                if (!preview) {
                    const suffix = page.page > 1 ? ` – Page ${page.page}` : '';
                    document.title = `Shop All Sweets & Snacks${suffix} | Meridian Alliance`;
                }
                if (page.page !== location.page) {
                    const url = new URL(window.location.href);
                    if (page.page > 1) url.searchParams.set('page', String(page.page));
                    else url.searchParams.delete('page');
                    window.history.replaceState(null, '', url);
                    setLocation(readShopLocation(url.search));
                }
            } catch {
                if (!controller.signal.aborted) setFailedKey(requestKey);
            }
        }

        const timer = window.setTimeout(load, debounceSearch ? 250 : 0);
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [requestKey, searchParams, savedBody, debounceSearch, location.page, preview]);

    useEffect(() => {
        const query = filters.q.trim().slice(0, 120);
        if (!query || preview) return;
        const timer = window.setTimeout(() => trackActivity({ event: 'search', query }), 600);
        return () => window.clearTimeout(timer);
    }, [filters.q, preview]);

    function scrollToListing() {
        listing.current?.focus({ preventScroll: true });
        listing.current?.scrollIntoView({ behavior: 'instant' });
    }

    useEffect(() => {
        function restoreLocation() {
            setDebounceSearch(false);
            setLocation(readShopLocation(window.location.search));
            setSavedOnly(window.location.hash === '#saved-products');
        }

        function onHashChange() {
            restoreLocation();
            if (window.location.hash === '#saved-products') scrollToListing();
        }

        if (['#shop-listing', '#saved-products'].includes(window.location.hash)) scrollToListing();
        if (new URLSearchParams(search).get('focus') === 'search') searchInput.current?.focus();
        window.addEventListener('popstate', restoreLocation);
        window.addEventListener('hashchange', onHashChange);
        return () => {
            window.removeEventListener('popstate', restoreLocation);
            window.removeEventListener('hashchange', onHashChange);
        };
    }, [search]);

    function updateFilters(next: ShopFilters, typing = false, clearSaved = false) {
        setDebounceSearch(typing);
        setLocation({ filters: next, page: 1 });
        const url = new URL(window.location.href);
        url.searchParams.delete('page');
        if (clearSaved && url.hash === '#saved-products') {
            url.hash = 'shop-listing';
            setSavedOnly(false);
        }
        for (const [key, value] of Object.entries(next)) {
            if (value.trim()) url.searchParams.set(key, value.trim());
            else url.searchParams.delete(key);
        }
        if (url.href === window.location.href) return;
        if (typing && new URLSearchParams(window.location.search).has('q') && location.page === 1) {
            window.history.replaceState(null, '', url);
        } else {
            window.history.pushState(null, '', url);
        }
    }

    function clearFilters() {
        (searchInput.current ?? listing.current)?.focus();
        updateFilters(readShopLocation('').filters, false, true);
    }

    function changePage(event: MouseEvent<HTMLAnchorElement>) {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const url = new URL(event.currentTarget.href);
        setDebounceSearch(false);
        window.history.pushState(null, '', url);
        setLocation(readShopLocation(url.search));
        scrollToListing();
    }

    const controls = {
        category: {
            label: 'Category',
            options: linkedOptions(shopCategoryChoices(result?.categories ?? []), filters.category, [
                { value: '', label: 'All categories' },
                ...legacyShopCategories.filter(({ value }) => value === filters.category || value === 'chocolate-and-snacks'),
            ]),
        },
        brand: {
            label: 'Brand',
            options: linkedOptions(result?.brands ?? [], filters.brand, [{ value: '', label: 'All brands' }]),
        },
    };
    const total = result?.total ?? 0;
    const count = `${number.format(total)} ${arabic ? 'منتج' : total === 1 ? 'product' : 'products'}`;
    const range = result?.from != null && result.to != null && result.lastPage > 1
        ? `${number.format(result.from)}–${number.format(result.to)} ${arabic ? 'من' : 'of'} `
        : '';
    const loadError = arabic ? 'تعذّر تحميل المنتجات' : 'Products couldn’t load';
    const status = loading ? (arabic ? 'جارٍ تحميل المنتجات…' : 'Loading products…') : failed ? loadError : range + count;

    return (
        <div className="meridian-shop page-width" data-page-section="shop">
            <h1 id="shop-heading">
                {localText(
                    settings.title || defaultPages.shop.title,
                    settings.titleAr,
                    content?.language ?? 'en',
                )}
            </h1>
            <section
                ref={listing}
                className="shop-listing"
                id="shop-listing"
                tabIndex={-1}
                aria-labelledby="shop-heading"
            >
                <div className="shop-toolbar">
                    <div className="shop-collections" role="group" aria-label="Collections" ref={collectionRow}>
                        {[{ id: '', title: 'All products' }, ...collections].map(({ id, title }) => (
                            <button
                                key={id}
                                className="shop-collection"
                                type="button"
                                aria-pressed={!savedOnly && filters.collection === id}
                                aria-controls="shop-products"
                                onClick={() => {
                                    if (savedOnly || filters.collection !== id) {
                                        updateFilters({ ...readShopLocation('').filters, collection: id }, false, true);
                                    }
                                }}
                            >
                                {title}
                            </button>
                        ))}
                        {savedOnly && <span className="shop-collection" aria-current="true">Saved products</span>}
                    </div>
                    <div className="shop-results">
                        {isFiltered && (
                            <button type="button" className="text-link" onClick={clearFilters}>
                                Clear filters
                            </button>
                        )}
                        <p role="status" className={failed ? 'sr-only' : undefined}>{status}</p>
                    </div>
                </div>
                {settings.filters.length > 0 && (
                    <div
                        className="shop-filters"
                        data-filter-count={settings.filters.length}
                        role="group"
                        aria-label="Product filters"
                    >
                        {settings.filters.map((filter) => {
                            if (filter === 'q') {
                                return (
                                    <label key="q" className="shop-control shop-search">
                                        <svg className="icon" aria-hidden="true">
                                            <use href="#icon-search" />
                                        </svg>
                                        <input
                                            ref={searchInput}
                                            type="search"
                                            maxLength={200}
                                            name="q"
                                            aria-label="Search products"
                                            value={filters.q}
                                            onChange={(event) =>
                                                updateFilters({ ...filters, q: event.target.value }, true)
                                            }
                                            placeholder="Search products…"
                                            autoComplete="off"
                                            spellCheck={false}
                                        />
                                    </label>
                                );
                            }
                            if (filter === 'sort') {
                                return <CatalogueSort key={filter} value={filters.sort} language={language}
                                    onChange={(sort) => updateFilters({ ...filters, sort })} />;
                            }
                            const { label, options } = controls[filter];
                            return (
                                <ChoiceDropdown
                                    key={filter}
                                    label={label}
                                    options={options}
                                    value={filters[filter]}
                                    triggerValue={filters[filter] ? undefined : <span>{label}</span>}
                                    onChange={(value) => updateFilters({ ...filters, [filter]: value })}
                                    className="shop-control shop-select"
                                    popupClassName="shop-options"
                                    alignItemWithTrigger={false}
                                />
                            );
                        })}
                    </div>
                )}
                <div id="shop-products" aria-busy={loading}>
                    {failed ? (
                        <div className="shop-empty">
                            <h2>{loadError}</h2>
                            <button type="button" className="shop-page-link" onClick={() => {
                                listing.current?.focus({ preventScroll: true });
                                setAttempt(attempt + 1);
                            }}>
                                {arabic ? 'إعادة المحاولة' : 'Try again'}
                            </button>
                        </div>
                    ) : result?.products.length ? (
                        <ul className="shop-grid" aria-label="Matching products">
                            {result.products.map((offer) => <ShopProductCard key={offer.id} offer={offer} />)}
                        </ul>
                    ) : loading ? (
                        <div className="shop-grid" aria-hidden="true">
                            {Array.from({ length: 5 }, (_, index) => <div key={index} className="shop-placeholder" />)}
                        </div>
                    ) : (
                        <div className="shop-empty">
                            <h2>{savedOnly ? 'No saved products match' : 'No products match'}</h2>
                            <p>{savedOnly ? 'Tap the heart on a product to save it here.' : 'Try another search or clear the filters to see the full range.'}</p>
                        </div>
                    )}
                </div>
                {!loading && !failed && result && result.lastPage > 1 && (
                    <ShopPagination page={result.page} lastPage={result.lastPage} language={language} onNavigate={changePage} />
                )}
            </section>
        </div>
    );
}

function ShopPagination({ page, lastPage, language, onNavigate }: {
    page: number;
    lastPage: number;
    language: 'en' | 'ar';
    onNavigate: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
    const arabic = language === 'ar';
    const number = new Intl.NumberFormat(language);
    const middle = Math.max(3, Math.min(lastPage - 2, page));
    const pages = lastPage <= 5
        ? Array.from({ length: lastPage }, (_, index) => index + 1)
        : [1, middle - 1, middle, middle + 1, lastPage];

    return (
        <nav className="shop-pagination" aria-label={arabic ? 'صفحات المنتجات' : 'Product pages'}>
            {page > 1 ? (
                <a className="shop-page-link shop-page-step" href={pageUrl(page - 1).href} onClick={onNavigate} rel="prev">
                    <svg className="icon" aria-hidden="true"><use href="#icon-left" /></svg>
                    {arabic ? 'السابق' : 'Previous'}
                </a>
            ) : <span className="shop-page-step" />}
            <ul className="shop-page-numbers">
                {pages.map((item, index) => (
                    <li key={item}>
                        {item - (pages[index - 1] ?? item) > 1 && <span className="shop-page-gap" aria-hidden="true">…</span>}
                        {item === page ? (
                            <span className="shop-page-link" aria-current="page" aria-label={arabic ? `صفحة ${number.format(item)}` : `Page ${number.format(item)}`}>
                                {number.format(item)}
                            </span>
                        ) : (
                            <a className="shop-page-link" href={pageUrl(item).href} onClick={onNavigate} aria-label={arabic ? `صفحة ${number.format(item)}` : `Page ${number.format(item)}`}>
                                {number.format(item)}
                            </a>
                        )}
                    </li>
                ))}
            </ul>
            <span className="shop-page-summary" aria-current="page">
                {arabic ? `صفحة ${number.format(page)} من ${number.format(lastPage)}` : `Page ${number.format(page)} of ${number.format(lastPage)}`}
            </span>
            {page < lastPage ? (
                <a className="shop-page-link shop-page-step" href={pageUrl(page + 1).href} onClick={onNavigate} rel="next">
                    {arabic ? 'التالي' : 'Next'}
                    <svg className="icon" aria-hidden="true"><use href="#icon-right" /></svg>
                </a>
            ) : <span className="shop-page-step" />}
        </nav>
    );
}
