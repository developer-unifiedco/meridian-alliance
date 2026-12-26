import { useSyncExternalStore } from 'react';
import { MeridianWordmark } from './MeridianWordmark';
import { PackDisplay } from './PackDisplay';
import './meridian-hero.css';

const portraitQuery = '(max-width: 760px), (max-aspect-ratio: 1/1)';

function subscribeToLayout(update: () => void) {
    const query = window.matchMedia(portraitQuery);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
}

export function MeridianHero() {
    const portrait = useSyncExternalStore(
        subscribeToLayout,
        () => window.matchMedia(portraitQuery).matches,
        () => false,
    );

    return (
        <>
            <div className="topas-cursor" aria-hidden="true">
                <span></span>
                <b></b>
            </div>
            <section className="home-hero" aria-labelledby="hero-heading">
                <div className="hero-stage">
                    <div className="topas-motif-frame" aria-hidden="true">
                        <img
                            className="topas-motif"
                            src="/meridian-assets/assets/topas-hero/meridian-motif.webp"
                            width="1104"
                            height="1370"
                            alt=""
                            decoding="async"
                        />
                    </div>
                    <p className="topas-kicker">
                        <span>Confectionery</span>
                        <span>By Meridian</span>
                        <span>UAE · Export</span>
                    </p>
                    <h1 id="hero-heading" className="topas-title">
                        <span className="sr-only">Meridian Alliance wholesale confectionery</span>
                        <MeridianWordmark />
                    </h1>
                    <div className="hero-art" aria-hidden="true">
                        <PackDisplay portrait={portrait} />
                    </div>
                    <div className="topas-foot">
                        <p className="topas-tagline">
                            Sweets &amp; snacks for retailers and distributors.
                        </p>
                        <a className="topas-trade" href="#wholesale" data-topas-cursor="Enquire">
                            <small>UAE &amp; export</small>
                            <strong>Wholesale</strong>
                            <span>Enquiries</span>
                        </a>
                    </div>
                    <button
                        type="button"
                        className="topas-stamp"
                        aria-label="Pause hero and ribbon motion"
                        aria-pressed="false"
                        data-topas-pause=""
                        data-topas-cursor="Pause"
                    >
                        <svg className="topas-stamp-ring" viewBox="0 0 160 160" aria-hidden="true">
                            <defs>
                                <path
                                    id="topas-stamp-circle"
                                    d="M80 80m-58 0a58 58 0 1 1 116 0a58 58 0 1 1 -116 0"
                                />
                            </defs>
                            <text>
                                <textPath href="#topas-stamp-circle" textLength="356">
                                    MERIDIAN · SWEETS &amp; SNACKS ·
                                </textPath>
                            </text>
                        </svg>
                        <svg className="topas-stamp-icon" viewBox="0 0 64 64" aria-hidden="true">
                            <use href="#topas-icon-candy"></use>
                        </svg>
                    </button>
                    <a
                        className="topas-scroll"
                        href="#catalogue"
                        aria-label="Scroll to the range"
                        data-topas-cursor="Browse"
                    >
                        <span>Scroll</span>
                        <i aria-hidden="true"></i>
                    </a>
                </div>
            </section>
        </>
    );
}
