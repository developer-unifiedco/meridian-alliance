import { StorefrontLink } from '@/components/storefront/storefront-link';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { HouseHomepage } from './homepage-content';
import styles from './house-hero.module.css';

const pinQuery = '(prefers-reduced-motion: no-preference) and (min-height: 540px)';
export function HouseHero({ hero, productHref, anchor = 'hero', primary = true, preview = false }: {
    hero: HouseHomepage['hero'];
    productHref?: (id: string) => string | undefined;
    anchor?: string;
    primary?: boolean;
    preview?: boolean;
}) {
    const { scenes } = hero;
    const heading = useId();
    const Heading = primary ? 'h1' : 'h2';
    const track = useRef<HTMLElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const [index, setIndex] = useState(0);
    const [ambient, setAmbient] = useState(true);
    const current = scenes[index];
    const href = current && productHref?.(current.productId || current.id);

    useEffect(() => {
        if (preview) return;
        const section = track.current;
        const frame = stage.current;
        if (!section || !frame) return;
        const media = window.matchMedia(pinQuery);
        let raf = 0;
        let previousProgress = -1;
        function update() {
            raf = 0;
            if (!section || !frame) return;
            const rect = section.getBoundingClientRect();
            frame.dataset.onscreen = String(rect.bottom > 0 && rect.top < window.innerHeight);
            if (!media.matches || scenes.length < 2) {
                if (frame.dataset.scrubbing) {
                    delete frame.dataset.scrubbing;
                    frame.style.removeProperty('--tour-progress');
                    previousProgress = -1;
                }
                return;
            }
            const travel = rect.height - frame.offsetHeight;
            if (travel <= 0) return;
            const progress = Math.max(0, Math.min(scenes.length, (-rect.top * scenes.length) / travel));
            frame.style.setProperty('--header-space', Math.max(0, rect.top) + 'px');
            if (progress === previousProgress) return;
            previousProgress = progress;
            frame.dataset.scrubbing = 'true';
            frame.style.setProperty('--tour-progress', String(progress / scenes.length));
            setIndex(Math.min(scenes.length - 1, Math.floor(progress)));
        }
        function schedule() {
            if (!raf) raf = requestAnimationFrame(update);
        }
        update();
        const resize = new ResizeObserver(schedule);
        resize.observe(section);
        resize.observe(frame);
        window.addEventListener('scroll', schedule, { passive: true });
        media.addEventListener('change', schedule);
        return () => {
            cancelAnimationFrame(raf);
            resize.disconnect();
            window.removeEventListener('scroll', schedule);
            media.removeEventListener('change', schedule);
        };
    }, [scenes.length, preview]);

    function step(next: number, fromKeyboard: boolean) {
        const section = track.current;
        const frame = stage.current;
        if (!section || !frame) return;
        if (window.matchMedia(pinQuery).matches) {
            const rect = section.getBoundingClientRect();
            const distance = (rect.height - frame.offsetHeight) / scenes.length;
            const top = window.scrollY + rect.top + (next === 0 ? 0 : next + 0.15) * distance;
            window.scrollTo({ top, behavior: fromKeyboard ? 'instant' : 'smooth' });
            return;
        }
        setIndex(next);
    }

    return (
        <section
            ref={track}
            className={styles.track}
            id={anchor}
            aria-labelledby={heading}
            data-sequence={!preview && scenes.length > 1}
            style={{ '--stops': scenes.length } as CSSProperties}
        >
            <div ref={stage} className={styles.stage} data-ambient={!preview && ambient}>
                <img
                    className={`photo-fill ${styles.backdrop}`}
                    src={hero.backgroundImage}
                    alt=""
                    width={1800}
                    height={766}
                    fetchPriority="high"
                />
                <div className={styles.inner}>
                    <div className={styles.copy}>
                        <Heading id={heading}>
                            {hero.title} <span className="heading-accent">{hero.accent}</span>
                        </Heading>
                        <p>{hero.introduction}</p>
                        <StorefrontLink className="cta" href={hero.actionHref}>
                            {hero.actionLabel} <span aria-hidden="true">↗</span>
                        </StorefrontLink>
                    </div>
                    {current && (
                        <div className={styles.showcase}>
                            <div className={styles.art} aria-hidden="true">
                                {scenes.map(
                                    ({ id, bottleImage, topNoteImage, heartNoteImage, baseNoteImage }, i) => (
                                        <div
                                            key={id}
                                            className={styles.scene}
                                            data-scent={id}
                                            data-active={i === index}
                                        >
                                            {bottleImage && (
                                                <div className={styles.bottle} data-bottle>
                                                    <img
                                                        className="photo-fill"
                                                        src={bottleImage}
                                                        alt=""
                                                        width={600}
                                                        height={750}
                                                        loading={i < 2 ? 'eager' : 'lazy'}
                                                        fetchPriority={i === 0 ? 'high' : undefined}
                                                    />
                                                </div>
                                            )}
                                            {[topNoteImage, heartNoteImage, baseNoteImage].map(
                                                (src, n) =>
                                                    src && (
                                                        <div key={n} className={styles.note} data-note={n}>
                                                            <img
                                                                className="photo-fill"
                                                                src={src}
                                                                alt=""
                                                                width={400}
                                                                height={400}
                                                                loading={i < 2 ? 'eager' : 'lazy'}
                                                            />
                                                        </div>
                                                    ),
                                            )}
                                        </div>
                                    ),
                                )}
                            </div>
                            <div className={styles.caption}>
                                <div aria-live="polite" aria-atomic="true">
                                    <p className={styles.name}>
                                        {href ? <StorefrontLink className="house-product-text-link" href={href}>{current.name}</StorefrontLink> : current.name}
                                    </p>
                                    {current.notes && <p className={styles.notes}>{current.notes}</p>}
                                </div>
                                <div
                                    className={styles.controls}
                                    aria-label="Fragrance navigation"
                                    role="group"
                                >
                                    <button
                                        className={styles.ambient}
                                        aria-label="Ambient movement"
                                        aria-pressed={ambient}
                                        title={ambient ? 'Pause ambient movement' : 'Play ambient movement'}
                                        onClick={() => setAmbient(!ambient)}
                                    >
                                        <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
                                            {ambient ? (
                                                <path d="M6 4h2.8v12H6zm5.2 0H14v12h-2.8z" />
                                            ) : (
                                                <path d="m6 3 10 7-10 7z" />
                                            )}
                                        </svg>
                                    </button>
                                    {scenes.length > 1 && (
                                        <>
                                            <button
                                                aria-label="Previous fragrance"
                                                disabled={index === 0}
                                                onClick={(event) => step(index - 1, event.detail === 0)}
                                            >
                                                ←
                                            </button>
                                            <span aria-label={`Fragrance ${index + 1} of ${scenes.length}`}>
                                                {index + 1} / {scenes.length}
                                            </span>
                                            <button
                                                aria-label="Next fragrance"
                                                disabled={index === scenes.length - 1}
                                                onClick={(event) => step(index + 1, event.detail === 0)}
                                            >
                                                →
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
