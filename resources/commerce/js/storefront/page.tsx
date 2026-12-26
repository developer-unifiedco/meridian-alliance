import { StorefrontLink } from '@/components/storefront/storefront-link';
import { Heart } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { HouseWordmark } from '@/components/house-wordmark';
import { productVariantHref } from '@/data/catalogue';
import { useStorefront } from '@/hooks/storefront-state';
import { BottlePurchase } from './bottle-purchase';
import { ProductCard } from './fragrance-edits';
import type { Fragrance } from './fragrances';
import type { HouseCatalogue, HouseHomepage, Shelf } from './homepage-content';
import { HouseSectionView } from './house-section-view';
import { houseProducts, occasions, sectionContent, sectionHref, sectionTitle } from './house-sections';

export { toFragrance } from './house-sections';

type Panel = 'search' | 'menu' | 'saved' | Shelf | null;
type IconName = 'search' | 'bag' | 'arrow' | 'down' | 'menu' | 'close';
function Icon({ name }: { name: IconName }) {
    const paths: Record<IconName, React.ReactNode> = {
        search: (
            <>
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 5 5" />
            </>
        ),
        bag: (
            <>
                <path d="M5 8.5h14l1 12H4l1-12Z" />
                <path d="M9 9V6a3 3 0 0 1 6 0v3" />
            </>
        ),
        arrow: <path d="M3 12h17m-6-6 6 6-6 6" />,
        down: <path d="M12 3v17m-5-5 5 5 5-5" />,
        menu: <path d="M3 8h18M3 16h18" />,
        close: <path d="m6 6 12 12M6 18 18 6" />,
    };
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            {paths[name]}
        </svg>
    );
}

export default function Storefront({
    homepage,
    catalogue,
    renderListing,
    children,
    path = '/',
    account,
    mobileAccount,
    shoppingCountry,
    footerExtras,
}: {
    homepage: HouseHomepage;
    catalogue: HouseCatalogue;
    renderListing?: (renderCard: (product: Fragrance) => ReactNode) => ReactNode;
    children?: ReactNode;
    path?: string;
    account?: ReactNode;
    mobileAccount?: ReactNode;
    shoppingCountry?: ReactNode;
    footerExtras?: ReactNode;
}) {
    const { header, footer, shopping, shelves } = homepage;
    const fragrances = useMemo(() => houseProducts(homepage, catalogue), [homepage, catalogue]);
    const products = useMemo(() => new Map(fragrances.map((product) => [product.id, product])), [fragrances]);
    const productFor = (id: string) => products.get(catalogue.references[id] ?? id);
    const productsFor = (ids: string[]) => ids.flatMap((id) => {
        const product = productFor(id);
        return product ? [product] : [];
    });
    const {
        bagCount: count, openBag, addToBag, wishes, toggleWish,
        catalogue: liveCatalogue, currency, onSearchTrigger,
    } = useStorefront();
    const onHome = path === '/';
    const listing = Boolean(renderListing);
    const homeHref = (href: string) => {
        const target = sectionHref(href, homepage.sections);
        return !onHome && target.startsWith('#') ? `/${target}` : target;
    };
    const heroSection = homepage.sections.find((section) => section.template === 'hero');
    const edits = homepage.sections.filter(({ template }) => Object.hasOwn(homepage.edits, template));
    const sections = Object.entries(header.navigation);
    const brandName = `${header.brandFirstLine} ${header.brandSecondLine}`;
    const [panel, setPanel] = useState<Panel>(null);

    const [query, setQuery] = useState('');
    const [sizes, setSizes] = useState<Record<string, number>>({});
    const [pinned, setPinned] = useState(false);
    const announcement = useRef<HTMLAnchorElement>(null);
    const dialog = useRef<HTMLDialogElement>(null);

    const shelfKey = typeof panel === 'string' && Object.hasOwn(shelves, panel) ? (panel as Shelf) : null;
    const shelf = shelfKey ? shelves[shelfKey] : null;
    const results = fragrances.filter((p) =>
        p.product && [p.name, p.family, ...p.notes].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
    );

    function detailHref(fragrance: Fragrance) {
        const record = fragrance.product;
        return record ? productVariantHref(record.href, sizes[record.id]) : undefined;
    }

    useEffect(() => {
        const banner = announcement.current;
        if (!banner || !('IntersectionObserver' in window)) return;
        const observer = new IntersectionObserver(([entry]) => {
            setPinned(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
        });
        observer.observe(banner);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!onHome || !('IntersectionObserver' in window)) return;
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (entry.isIntersecting && !motion.matches) {
                        entry.target.animate(
                            [
                                {
                                    opacity: 0.25,
                                    transform: 'translateY(32px)',
                                    filter: 'blur(5px)',
                                },
                                { opacity: 1, transform: 'none', filter: 'blur(0)' },
                            ],
                            { duration: 850, easing: 'cubic-bezier(.16,1,.3,1)' },
                        );
                    }
                    if (entry.isIntersecting) observer.unobserve(entry.target);
                }
            },
            { threshold: 0.12 },
        );
        document.querySelectorAll('[data-reveal]').forEach((el) => observer.observe(el));
        return () => observer.disconnect();
    }, [onHome]);

    useEffect(() => {
        setPanel(null);
    }, [path]);

    useEffect(() => {
        const el = dialog.current;
        if (panel && el && !el.open) el.showModal();
        if (!panel && el?.open) el.close();
        if (panel && el) {
            el.scrollTop = 0;
            if (panel === 'search') el.querySelector('input')?.focus({ preventScroll: true });
            else
                el.querySelector<HTMLButtonElement>('.close')?.focus({
                    preventScroll: true,
                });
        }
        document.body.style.overflow = panel ? 'hidden' : '';
        return () => {
            document.body.style.overflow = '';
        };
    }, [panel]);

    function purchaseControls(fragrance: Fragrance) {
        const { product } = fragrance;
        if (!product?.variants.length) return null;
        const selected =
            product.variants.find((variant) => variant.id === sizes[product.id]) ?? product.variants[0];
        return (
            <BottlePurchase
                key={product.id}
                product={product}
                selected={selected}
                addLabel={shopping.addToBag}
                onChoose={(variant) => setSizes((previous) => ({ ...previous, [product.id]: variant.id }))}
                onAdd={() => {
                    addToBag(product, selected);
                    openBag();
                }}
            />
        );
    }
    function renderCard(product: Fragrance, allowSave = listing, showFamily = listing) {
        const record = product.product;
        const saved = record ? wishes.includes(record.id) : false;
        return (
            <ProductCard
                key={product.id}
                product={product}
                href={detailHref(product)}
                showFamily={showFamily}
                save={allowSave && record ? { saved, toggle: () => toggleWish(record) } : undefined}
            >
                {purchaseControls(product) ?? (listing && <p className="listing-unavailable">Unavailable</p>)}
            </ProductCard>
        );
    }
    return (
        <div className="house-storefront">
            <StorefrontLink className="skip" href="#main">
                Skip to content
            </StorefrontLink>
            <StorefrontLink id="top" ref={announcement} className="announcement" href={homeHref(header.announcementHref)}>
                {header.announcement} <span aria-hidden="true">⟶</span>
            </StorefrontLink>
            <header className="masthead" data-pinned={pinned}>
                <div className="masthead-bar">
                    <button
                        className="mobile icon"
                        aria-label="Open navigation"
                        aria-haspopup="dialog"
                        aria-expanded={panel === 'menu'}
                        onClick={() => setPanel('menu')}
                    >
                        <Icon name="menu" />
                    </button>
                    <nav aria-label="Main navigation">
                        {sections.map(([id, { label, href }]) => (
                            <StorefrontLink key={id} href={homeHref(href)}>
                                {label}
                            </StorefrontLink>
                        ))}
                        <StorefrontLink href="/products" aria-current={path === '/products' ? 'page' : undefined}>Shop all</StorefrontLink>
                    </nav>
                    <StorefrontLink className="brand" href={onHome ? '#top' : '/'} aria-label={`${brandName} home`}>
                        <img src={header.logoImage} alt="" width={36} height={29} />
                        <HouseWordmark
                            firstLine={header.brandFirstLine}
                            secondLine={header.brandSecondLine}
                        />
                    </StorefrontLink>
                    <div className="tools">
                        {shoppingCountry && <div className="masthead-country">{shoppingCountry}</div>}
                        <button
                            className="icon"
                            aria-label="Search fragrances"
                            onClick={() => {
                                if (listing && liveCatalogue) {
                                    onSearchTrigger();
                                    return;
                                }
                                setQuery('');
                                setPanel('search');
                            }}
                        >
                            <Icon name="search" />
                        </button>
                        <button className="icon saved-shortcut" aria-label="Saved fragrances" aria-haspopup="dialog" onClick={() => setPanel('saved')}>
                            <Heart aria-hidden="true" strokeWidth={1.45} />
                        </button>
                        <button
                            className="icon bag"
                            aria-label={`Open bag, ${count} ${count === 1 ? 'item' : 'items'}`}
                            aria-haspopup="dialog"
                            onClick={openBag}
                        >
                            <Icon name="bag" />
                            {count > 0 && <b>{count}</b>}
                        </button>
                        {account}
                    </div>
                </div>
            </header>
            {renderListing ? renderListing(renderCard) : children ?? (
            <main id="main" tabIndex={-1}>
                {homepage.sections.map((section, index) => (
                    <HouseSectionView
                        key={section.id}
                        section={section}
                        homepage={homepage}
                        records={catalogue.sectionRecords ?? {}}
                        productFor={productFor}
                        detailHref={detailHref}
                        renderCard={(product, showFamily) => renderCard(product, false, showFamily)}
                        purchaseControls={purchaseControls}
                        openShelf={setPanel}
                        linkTo={homeHref}
                        primary={heroSection ? section.id === heroSection.id : index === 0}
                    />
                ))}
            </main>
            )}
            <footer>
                <div className="footer-grid">
                    <StorefrontLink className="footer-brand" href={onHome ? '#top' : '/'} aria-label={`${brandName} home`}>
                        <img src={header.logoImage} alt="" width={64} height={50} loading="lazy" />
                        <HouseWordmark
                            firstLine={header.brandFirstLine}
                            secondLine={header.brandSecondLine}
                        />
                    </StorefrontLink>
                    <div>
                        <h3>{footer.perfumes}</h3>
                        {(Object.keys(shelves) as Shelf[]).map((key) => {
                            if (key === 'all') return <StorefrontLink key={key} href="/products">{shelves[key].label}</StorefrontLink>;
                            if (!onHome) {
                                const slug = key === 'new' ? 'new-in' : key;
                                const available = liveCatalogue?.collections.some((collection) => collection.slug === slug);
                                return <StorefrontLink key={key} href={available ? `/products?collection=${slug}` : homeHref('#categories')}>{shelves[key].label}</StorefrontLink>;
                            }
                            return <button key={key} onClick={() => setPanel(key)}>{shelves[key].label}</button>;
                        })}
                    </div>
                    <div>
                        <h3>{footer.collections}</h3>
                        {edits.filter(({ template }) => !occasions.has(template)).map((edit) => (
                            <StorefrontLink key={edit.id} href={(onHome ? '' : '/') + '#' + edit.anchor}>
                                {sectionTitle(sectionContent(homepage, edit)) || edit.name}
                            </StorefrontLink>
                        ))}
                    </div>
                    <div>
                        <h3>{footer.occasions}</h3>
                        {edits.filter(({ template }) => occasions.has(template)).map((edit) => (
                            <StorefrontLink key={edit.id} href={(onHome ? '' : '/') + '#' + edit.anchor}>
                                {sectionTitle(sectionContent(homepage, edit)) || edit.name}
                            </StorefrontLink>
                        ))}
                    </div>
                </div>
                <div className="footer-base">
                    <small>{footer.copyright}</small>
                    {footerExtras}
                    <StorefrontLink href="#main">{footer.backToTop} ↑</StorefrontLink>
                </div>
            </footer>
            <dialog
                ref={dialog}
                aria-label={
                    shelf?.label ??
                    (panel === 'search'
                          ? shopping.searchTitle
                          : panel === 'saved' ? 'Saved fragrances' : shopping.menuTitle)
                }
                onCancel={() => setPanel(null)}
                onClick={(e) => {
                    if (e.target === e.currentTarget) setPanel(null);
                }}
            >
                <div className="sheet">
                    <button className="icon close" onClick={() => setPanel(null)} aria-label="Close panel">
                        <Icon name="close" />
                    </button>
                    {shelf && (
                        <>
                            <h2>{shelf.label}</h2>
                            <div className="shelf-grid">{productsFor(shelf.products).map((product) => renderCard(product))}</div>
                        </>
                    )}
                    {panel === 'saved' && (
                        <>
                            <h2>Saved fragrances</h2>
                            {wishes.length ? (
                                <div className="shelf-grid">
                                    {fragrances.filter(({ product }) => product && wishes.includes(product.id)).map((product) => renderCard(product, true))}
                                </div>
                            ) : <p>Your saved fragrances will appear here.</p>}
                        </>
                    )}
                    {panel === 'search' && (
                        <>
                            <h2>{shopping.searchTitle}</h2>
                            <input
                                name="fragrance-search"
                                autoComplete="off"
                                type="search"
                                aria-label={shopping.searchPrompt}
                                placeholder={shopping.searchPrompt}
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                            />
                            {results.map((p) => (
                                <StorefrontLink className="row house-product-text-link" key={p.id} href={detailHref(p)}>
                                    {p.name}
                                    <span>{p.family}</span>
                                </StorefrontLink>
                            ))}
                            {!results.length && <p>{shopping.noResults}</p>}
                        </>
                    )}
                    {panel === 'menu' && (
                        <>
                            <h2>{shopping.menuTitle}</h2>
                            {shoppingCountry}
                            {[
                                ...sections.map(([id, link]) => ({ id, ...link })),
                                ...edits.map((edit) => ({
                                    id: edit.id,
                                    label: sectionTitle(sectionContent(homepage, edit)) || edit.name,
                                    href: '#' + edit.id,
                                })),
                                { id: 'shop-all', label: shelves.all.label, href: '/products' },
                            ].map(({ id, label, href }) => (
                                <StorefrontLink className="row" key={id} href={homeHref(href)} onClick={() => setPanel(null)}>
                                    {label}
                                    <Icon name="arrow" />
                                </StorefrontLink>
                            ))}
                            <button type="button" className="row menu-saved" onClick={() => setPanel('saved')}>
                                Saved fragrances <Heart aria-hidden="true" />
                            </button>
                            {mobileAccount}
                        </>
                    )}
                </div>
            </dialog>
        </div>
    );
}
