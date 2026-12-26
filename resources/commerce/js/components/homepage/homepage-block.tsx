import { StorefrontLink } from '@/components/storefront/storefront-link';
import {
    Fragment,
    useCallback,
    useEffect,
    useId,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { ArrowIcon, LineArrowIcon } from '@/components/storefront/icons';
import {
    ProductCard,
    ProductPurchase,
} from '@/components/storefront/product-card';
import { OfferPrice } from '@/components/storefront/offer-price';
import {
    catalogueTiles,
    displayItem,
    type DisplayItem,
    type Records,
    type Section,
} from '@/data/homepage';
import { useStorefront } from '@/hooks/use-storefront';
function useCarouselTrack() {
    const trackRef = useRef<HTMLDivElement | null>(null);
    const [canPrev, setCanPrev] = useState(false);
    const [canNext, setCanNext] = useState(false);

    const updateControls = useCallback(() => {
        const track = trackRef.current;
        if (!track) {
            return;
        }
        setCanPrev(track.scrollLeft > 1);
        setCanNext(
            track.scrollLeft + track.clientWidth < track.scrollWidth - 1,
        );
    }, []);

    useEffect(() => {
        const track = trackRef.current;
        if (!track) {
            return;
        }
        updateControls();
        track.addEventListener('scroll', updateControls, { passive: true });
        const observer = new ResizeObserver(updateControls);
        observer.observe(track);
        for (const child of track.children) observer.observe(child);
        return () => {
            track.removeEventListener('scroll', updateControls);
            observer.disconnect();
        };
    }, [updateControls]);

    const scrollStep = useCallback((direction: -1 | 1) => {
        const track = trackRef.current;
        const firstChild = track?.firstElementChild as HTMLElement | null;
        if (!track || !firstChild) {
            return;
        }
        const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
        const step = firstChild.offsetWidth + gap;
        const reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;
        track.scrollBy({
            left: direction * step,
            behavior: reducedMotion ? 'instant' : 'smooth',
        });
    }, []);

    return { trackRef, canPrev, canNext, scrollStep };
}

function CarouselControls({
    carouselId,
    prevLabel,
    nextLabel,
    canPrev,
    canNext,
    onStep,
}: {
    carouselId: string;
    prevLabel: string;
    nextLabel: string;
    canPrev: boolean;
    canNext: boolean;
    onStep: (direction: -1 | 1) => void;
}) {
    return (
        <div className="carousel-controls">
            <button
                type="button"
                aria-controls={carouselId}
                aria-label={prevLabel}
                disabled={!canPrev}
                onClick={() => onStep(-1)}
            >
                <LineArrowIcon />
            </button>
            <button
                type="button"
                aria-controls={carouselId}
                aria-label={nextLabel}
                disabled={!canNext}
                onClick={() => onStep(1)}
            >
                <LineArrowIcon />
            </button>
        </div>
    );
}

function Copy({ text = '' }: { text?: string }) {
    return (
        <>
            {text.split('\n').map((line, i) => (
                <Fragment key={i}>
                    {i > 0 && <br />}
                    {line.split(/(\*[^*]+\*|✧)/g).map((part, j) => {
                        if (part === '✧') {
                            return (
                                <span
                                    key={j}
                                    className="decorative-asterisk"
                                    aria-hidden="true"
                                />
                            );
                        }
                        return part.startsWith('*') && part.endsWith('*') ? (
                            <em key={j}>{part.slice(1, -1)}</em>
                        ) : (
                            part
                        );
                    })}
                </Fragment>
            ))}
        </>
    );
}

function Action({
    label,
    href,
    children,
    className,
}: {
    href?: string;
    label?: string;
    children: ReactNode;
    className?: string;
}) {
    if (!href) return <div className={className}>{children}</div>;
    return (
        <StorefrontLink href={href} className={className} aria-label={label}>
            {children}
        </StorefrontLink>
    );
}

function Photo({ item, className }: { item: DisplayItem; className?: string }) {
    return item.image ? (
        <img className={className} src={item.image} alt="" loading="lazy" />
    ) : null;
}

function ProductEntry({
    item,
    children,
}: {
    item: DisplayItem;
    children: ReactNode;
}) {
    if (!item.product) return <>{children}</>;
    return (
        <div className="cms-product-entry">
            {children}
            <ProductPurchase product={item.product} />
        </div>
    );
}

export function RecordCard({ item }: { item: DisplayItem }) {
    if (item.product)
        return (
            <ProductCard
                product={item.product}
                image={item.image}
                title={item.label}
                subtitle={item.detail}
            />
        );
    return (
        <article className="product-card">
            <Action
                href={item.href}
                label={item.label}
                className="product-image cms-card-image"
            >
                {item.image ? (
                    <Photo item={item} />
                ) : (
                    <span aria-hidden="true">{item.label.slice(0, 1)}</span>
                )}
            </Action>
            <div className="product-meta">
                <p className="product-brand">{item.detail}</p>
                <Action className="product-name" href={item.href}>
                    {item.label}
                </Action>
                {item.price != null && (
                    <span className="product-price">
                        <OfferPrice variant={{ price: item.price, currency: item.currency, compareAt: item.compareAt }} />
                    </span>
                )}
            </div>
        </article>
    );
}

function Wave({ message, id }: { message: string; id: string }) {
    const ref = useRef<SVGTextPathElement>(null);
    const paused = useRef(false);
    useEffect(() => {
        if (ref.current?.closest('[inert]')) return;
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        let frame = 0,
            previous = 0,
            offset = 0;
        const tick = (time: number) => {
            if (previous && !paused.current)
                offset =
                    (offset + Math.min(time - previous, 50) * 0.035) % 1800;
            previous = time;
            ref.current?.setAttribute('startOffset', String(-offset));
            frame = requestAnimationFrame(tick);
        };
        const update = () => {
            cancelAnimationFrame(frame);
            previous = 0;
            if (!motion.matches && !document.hidden)
                frame = requestAnimationFrame(tick);
        };
        update();
        motion.addEventListener('change', update);
        document.addEventListener('visibilitychange', update);
        return () => {
            cancelAnimationFrame(frame);
            motion.removeEventListener('change', update);
            document.removeEventListener('visibilitychange', update);
        };
    }, []);
    return (
        <div
            className="wave-marquee"
            aria-label={message}
            onPointerEnter={() => (paused.current = true)}
            onPointerLeave={() => (paused.current = false)}
        >
            <svg
                viewBox="0 0 1440 290"
                preserveAspectRatio="none"
                aria-hidden="true"
            >
                <defs>
                    <path
                        id={id}
                        d="M-1800 145 C-1500 145 -1500 45 -1200 45 S-900 245 -600 245 S-300 45 0 45 S300 245 600 245 S900 45 1200 45 S1500 245 1800 245 S2100 45 2400 45 S2700 245 3000 245 S3300 45 3600 45"
                    />
                </defs>
                <path
                    d="M-1800 145 C-1500 145 -1500 45 -1200 45 S-900 245 -600 245 S-300 45 0 45 S300 245 600 245 S900 45 1200 45 S1500 245 1800 245 S2100 45 2400 45 S2700 245 3000 245 S3300 45 3600 45 L3600 400 L-1800 400Z"
                    fill="var(--cms-background,#fff3ec)"
                />
                <use href={'#' + id} className="wave-band" />
                <text dy="13">
                    <textPath
                        ref={ref}
                        href={'#' + id}
                        textLength="10800"
                        lengthAdjust="spacingAndGlyphs"
                    >
                        {(message + ' ').repeat(6)}
                    </textPath>
                </text>
            </svg>
        </div>
    );
}

export function HomepageBlock({
    section,
    records,
}: {
    section: Section;
    records: Records;
}) {
    const f = section.fields;
    const { catalogue } = useStorefront();
    const items =
        catalogueTiles(section, catalogue) ??
        section.items.flatMap((i) => displayItem(section, i, records) ?? []);
    const id = useId().replace(/:/g, '');
    const carousel = useCarouselTrack();
    const [group, setGroup] = useState('');
    const [joined, setJoined] = useState(false);
    const selectedGroup = section.groups.includes(group)
        ? group
        : section.groups[0];
    const primary = items[0];
    const cta = (secondary = false, style = 'text-link', arrow = true) => {
        const label = secondary ? f.secondaryButton : f.button;
        return (
            label && (
                <Action
                    href={secondary ? f.secondaryLink : f.buttonLink}
                    className={style}
                >
                    {label} {arrow && <ArrowIcon />}
                </Action>
            )
        );
    };
    const controls = (
        <CarouselControls
            carouselId={id + '-items'}
            prevLabel={'Previous ' + section.name}
            nextLabel={'Next ' + section.name}
            {...carousel}
            onStep={carousel.scrollStep}
        />
    );
    const heading = (slider = false) => (
        <div className="section-heading">
            <div>
                {f.eyebrow && <p className="eyebrow">{f.eyebrow}</p>}
                <h2>
                    <Copy text={f.title} />
                </h2>
            </div>
            {slider && controls}
        </div>
    );
    const grid = (cards = items) => (
        <div
            className="product-grid"
            ref={carousel.trackRef}
            id={id + '-items'}
        >
            {cards.map((item, i) => (
                <RecordCard item={item} key={item.product?.id ?? i} />
            ))}
        </div>
    );
    let body: ReactNode;
    let cls = '';
    switch (section.layout) {
        case 'hero':
            cls = 'hero hero--reference';
            body = (
                <>
                    <div className="hero-copy">
                        <span className="hero-blossom" aria-hidden="true">
                            ✧
                        </span>
                        <p className="eyebrow">{f.eyebrow}</p>
                        <h1>
                            <Copy text={f.title} />
                        </h1>
                        <p>{f.description}</p>
                        <div className="hero-ctas">
                            {cta(false, 'button')}
                            {cta(true, 'text-link', false)}
                        </div>
                        {primary?.product && (
                            <ProductPurchase product={primary.product} />
                        )}
                    </div>
                    <div className="hero-art">
                        <div className="hero-arch" aria-hidden="true">
                            <svg className="hero-thread" viewBox="0 0 400 540">
                                <path d="M440 58C251 215 17 80 55 207S455 299 321 135S136 360 395 402" />
                            </svg>
                        </div>
                        {primary && (
                            <Action
                                className="hero-product"
                                href={primary.href}
                            >
                                {primary.image && (
                                    <img
                                        src={primary.image}
                                        alt={primary.detail || primary.label}
                                        fetchPriority="high"
                                    />
                                )}
                            </Action>
                        )}
                        <span className="hero-spark" aria-hidden="true">
                            ✦
                        </span>
                        <span className="hero-product-caption">
                            {primary?.label}
                        </span>
                    </div>
                    <aside className="hero-aside">
                        <div className="hero-curation">
                            <span className="eyebrow">{f.asideEyebrow}</span>
                            <p>
                                <Copy text={f.asideTitle} />
                            </p>
                            <span>{f.asideText}</span>
                            <svg
                                className="handdrawn-arrow"
                                viewBox="0 0 80 70"
                                aria-hidden="true"
                            >
                                <path d="M70 7C10-5 8 44 42 36S41 5 30 31S32 57 66 57M56 48l12 10-14 7" />
                            </svg>
                        </div>
                        <StorefrontLink
                            className="explore-seal"
                            href={f.sealLink}
                            aria-label={f.seal}
                        >
                            <svg viewBox="0 0 140 140" aria-hidden="true">
                                <defs>
                                    <path
                                        id={id + '-circle'}
                                        d="M70 70m-53 0a53 53 0 1 1 106 0a53 53 0 1 1-106 0"
                                    />
                                </defs>
                                <text>
                                    <textPath
                                        href={'#' + id + '-circle'}
                                        textLength="333"
                                    >
                                        {(f.seal.toUpperCase() + ' · ').repeat(
                                            2,
                                        )}
                                    </textPath>
                                </text>
                            </svg>
                            <span
                                className="decorative-asterisk"
                                aria-hidden="true"
                            />
                        </StorefrontLink>
                    </aside>
                    {items.length > 1 && grid(items.slice(1))}
                </>
            );
            break;
        case 'marquee':
            body = <Wave id={id} message={f.message} />;
            break;
        case 'statement':
            cls = 'brand-statement wrap reveal';
            body = (
                <>
                    <p>
                        <Copy text={f.title} />
                    </p>
                    <span className="eyebrow">{f.eyebrow}</span>
                </>
            );
            break;
        case 'tiles':
        case 'concerns':
        case 'chooser': {
            const concern = section.layout === 'concerns',
                chooser = section.layout === 'chooser';
            cls = concern
                ? 'section concern-section'
                : chooser
                  ? 'section wrap chooser-section'
                  : 'section wrap categories';
            const content = (
                <>
                    {heading(true)}
                    <div
                        className={
                            'discovery-grid ' +
                            (concern
                                ? 'concern-tiles'
                                : chooser
                                  ? 'chooser-tiles'
                                  : 'category-tiles')
                        }
                        ref={carousel.trackRef}
                        id={id + '-items'}
                    >
                        {items.map((item, i) => (
                            <ProductEntry item={item} key={i}>
                                <Action
                                    className={`discovery-tile ${item.style}`}
                                    href={item.href}
                                >
                                    <Photo item={item} className="tile-photo" />
                                    <span className="tile-label">
                                        <span className="tile-title">
                                            {item.label}
                                        </span>
                                        {item.detail && (
                                            <span className="tile-detail">
                                                {item.detail}
                                            </span>
                                        )}
                                    </span>
                                    <span className="tile-arrow">
                                        <LineArrowIcon />
                                    </span>
                                </Action>
                            </ProductEntry>
                        ))}
                    </div>
                    {chooser && (
                        <div className="chooser-guides">
                            {cta(false, 'text-link', false)}
                            {cta(true, 'text-link', false)}
                        </div>
                    )}
                </>
            );
            body = concern ? <div className="wrap">{content}</div> : content;
            break;
        }
        case 'shelf':
            cls =
                'section product-shelf ' +
                (section.id.startsWith('bestsellers')
                    ? 'product-shelf-bestsellers'
                    : 'product-shelf-trending');
            body = (
                <div className="wrap">
                    {heading(true)}
                    {grid()}
                </div>
            );
            break;
        case 'tabs': {
            cls = 'section beauty-section';
            const activeItems = items.filter(
                (item) =>
                    !selectedGroup ||
                    (item.group || section.groups[0]) === selectedGroup,
            );
            body = (
                <div className="wrap">
                    <div className="section-heading reveal">
                        <h2>
                            <Copy text={f.title} />
                        </h2>
                        {cta()}
                    </div>
                    <div
                        className="tabs"
                        role="group"
                        aria-label={section.name}
                    >
                        {section.groups.map((g) => (
                            <button
                                type="button"
                                key={g}
                                aria-pressed={selectedGroup === g}
                                className={selectedGroup === g ? 'active' : ''}
                                onClick={() => setGroup(g)}
                            >
                                {g}
                            </button>
                        ))}
                    </div>
                    <div className="product-grid beauty-grid">
                        {activeItems.map((item, i) => (
                            <RecordCard
                                key={item.product?.id ?? i}
                                item={item}
                            />
                        ))}
                    </div>
                    {catalogue && selectedGroup && !activeItems.length && (
                        <p role="status">No products in {selectedGroup} yet.</p>
                    )}
                    {f.note && <p className="sample-note">{f.note}</p>}
                </div>
            );
            break;
        }
        case 'spotlight':
            cls = 'fragrance-section';
            body = (
                <>
                    <div className="fragrance-story">
                        {(f.image || primary?.image) && (
                            <img
                                src={f.image || primary?.image}
                                alt={f.imageAlt || primary?.label}
                                loading="lazy"
                            />
                        )}
                        <div>
                            <p className="eyebrow">{f.eyebrow}</p>
                            <h2>
                                <Copy text={f.title} />
                            </h2>
                            <p>
                                <Copy text={f.description} />
                            </p>
                            {cta(false, 'button light')}
                        </div>
                    </div>
                    <div className="fragrance-products">
                        <div className="section-heading">
                            <div>
                                <p className="eyebrow">{f.shelfEyebrow}</p>
                                <h2>
                                    <Copy text={f.shelfTitle} />
                                </h2>
                            </div>
                        </div>
                        {grid()}
                        {cta(true)}
                    </div>
                </>
            );
            break;
        case 'logos':
            cls = 'brands-section';
            body = (
                <div className="wrap">
                    <p className="eyebrow">{f.eyebrow}</p>
                    <h2>
                        <Copy text={f.title} />
                    </h2>
                    <div className="brand-logos">
                        {items.map((item, i) => (
                            <ProductEntry item={item} key={i}>
                                <Action
                                    href={item.href}
                                    className={'cms-brand ' + item.style}
                                >
                                    {item.image && <Photo item={item} />}{' '}
                                    {item.label}
                                </Action>
                            </ProductEntry>
                        ))}
                    </div>
                    {f.note && <p className="sample-note">{f.note}</p>}
                </div>
            );
            break;
        case 'campaign':
            cls = 'section wrap campaign-section';
            body = (
                <>
                    {heading()}
                    <div className="campaign-grid">
                        {items.map((item, i) => (
                            <ProductEntry item={item} key={i}>
                                <Action
                                    className={`campaign-card ${item.style}`}
                                    href={item.href}
                                >
                                    <span className="campaign-photo">
                                        <Photo item={item} />
                                        <span className="tile-label campaign-brand">
                                            {item.label}
                                        </span>
                                    </span>
                                    <span className="campaign-caption">
                                        {item.detail}
                                        <LineArrowIcon />
                                    </span>
                                </Action>
                            </ProductEntry>
                        ))}
                    </div>
                </>
            );
            break;
        case 'faq':
            cls = 'section wrap faq-section';
            body = (
                <>
                    <div>
                        <p className="eyebrow">{f.eyebrow}</p>
                        <h2>
                            <Copy text={f.title} />
                        </h2>
                        <span
                            className="faq-flower decorative-asterisk"
                            aria-hidden="true"
                        />
                    </div>
                    <div className="faq-list">
                        {items.map((item, i) => (
                            <ProductEntry item={item} key={i}>
                                <details open={i === 0}>
                                    <summary>{item.label}</summary>
                                    <p>{item.detail}</p>
                                    {item.image && <Photo item={item} />}
                                    {item.href && (
                                        <Action
                                            className="text-link"
                                            href={item.href}
                                        >
                                            {item.label} <ArrowIcon />
                                        </Action>
                                    )}
                                </details>
                            </ProductEntry>
                        ))}
                    </div>
                </>
            );
            break;
        case 'newsletter':
            cls = 'newsletter wrap reveal';
            body = (
                <>
                    <span
                        className="newsletter-flower decorative-asterisk"
                        aria-hidden="true"
                    />
                    <div>
                        <p className="eyebrow">{f.eyebrow}</p>
                        <h2>
                            <Copy text={f.title} />
                        </h2>
                        <p>{f.description}</p>
                    </div>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            setJoined(true);
                            event.currentTarget.reset();
                        }}
                    >
                        <label className="sr-only" htmlFor={id + '-email'}>
                            {f.placeholder}
                        </label>
                        <div className="focus-field">
                            <input
                                id={id + '-email'}
                                name="email"
                                type="email"
                                autoComplete="email"
                                required
                                placeholder={f.placeholder}
                            />
                            <button type="submit">
                                {f.button} <ArrowIcon />
                            </button>
                        </div>
                        <p role="status">
                            {joined ? f.successMessage : f.note}
                        </p>
                    </form>
                </>
            );
            break;
    }
    const bg =
        section.background === 'original' ? undefined : section.background;
    return (
        <section
            id={section.id}
            data-tile-background={section.tileBackground ?? false}
            data-frosted-labels={section.frostedLabels ?? true}
            className={'homepage-block ' + cls + (bg ? ' cms-pastel' : '')}
            style={
                {
                    background: bg,
                    '--cms-background': bg,
                } as React.CSSProperties
            }
        >
            {body}
            {['statement', 'newsletter', 'marquee'].includes(section.layout) &&
                items.length > 0 &&
                grid()}
        </section>
    );
}
