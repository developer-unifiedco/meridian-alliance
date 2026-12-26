import { useStorefrontContent } from '../storefront-translation';

export function AboutSection() {
    const content = useStorefrontContent();
    const tabs = content?.catalogueMenu ?? content?.megaMenu ?? [];
    const links = tabs
        .filter(({ id }) => id === 'brands' || id === 'collections')
        .flatMap(({ columns }) => columns.flatMap(({ links }) => links).slice(0, 2));

    return (
        <>
            <section id="about" aria-labelledby="about-heading">
                <svg
                    className="about-masks"
                    width="0"
                    height="0"
                    aria-hidden="true"
                    focusable="false"
                >
                    <defs>
                        <clipPath id="about-mask-a" clipPathUnits="objectBoundingBox">
                            <path d="M.03,.17 C.08,.04 .22,.01 .36,.06 C.5,.11 .61,.02 .77,.05 C.91,.07 .99,.15 .98,.31 L.96,.76 C.95,.91 .83,.98 .68,.94 C.53,.90 .43,.99 .27,.96 C.12,.93 .02,.84 .01,.68 L.01,.32 C.01,.25 .01,.21 .03,.17 Z"></path>
                        </clipPath>
                        <clipPath id="about-mask-b" clipPathUnits="objectBoundingBox">
                            <path d="M.02,.25 C.03,.10 .14,.02 .29,.04 C.45,.06 .55,.12 .70,.06 C.85,.01 .97,.10 .99,.25 L.98,.68 C.97,.84 .88,.96 .72,.97 C.57,.98 .47,.91 .32,.95 C.17,.99 .04,.89 .02,.74 C0,.57 0,.40 .02,.25 Z"></path>
                        </clipPath>
                        <clipPath id="about-mask-c" clipPathUnits="objectBoundingBox">
                            <path d="M.04,.14 C.13,.03 .27,.05 .40,.08 C.53,.11 .67,.02 .81,.07 C.94,.12 .99,.23 .97,.37 L.95,.73 C.94,.89 .82,.97 .67,.94 C.52,.91 .39,.99 .24,.95 C.10,.91 .02,.81 .01,.65 L.01,.31 C.01,.23 .02,.18 .04,.14 Z"></path>
                        </clipPath>
                        <clipPath id="about-mask-d" clipPathUnits="objectBoundingBox">
                            <path d="M.05,.11 C.16,.01 .30,.08 .42,.08 C.56,.08 .68,.01 .82,.06 C.95,.10 .99,.21 .98,.36 L.97,.73 C.96,.87 .86,.96 .72,.95 C.58,.93 .50,.88 .38,.94 C.24,1 .09,.93 .03,.82 C-.01,.73 0,.59 .01,.45 C.01,.29 .01,.17 .05,.11 Z"></path>
                        </clipPath>
                        <clipPath id="about-mask-e" clipPathUnits="objectBoundingBox">
                            <path d="M.06,.09 C.17,.02 .29,.07 .43,.06 C.57,.04 .69,.01 .82,.07 C.94,.13 .99,.25 .97,.40 L.95,.76 C.93,.90 .81,.98 .66,.94 C.53,.91 .41,.98 .27,.96 C.12,.93 .03,.84 .02,.69 L.01,.31 C.01,.20 .02,.13 .06,.09 Z"></path>
                        </clipPath>
                        <clipPath id="about-accent-a" clipPathUnits="objectBoundingBox">
                            <path d="M.02,.20 C.07,.05 .22,.01 .36,.07 C.52,.13 .62,.02 .79,.05 C.93,.08 1,.18 .98,.34 L.96,.78 C.94,.94 .81,.99 .66,.94 C.52,.89 .42,.99 .25,.96 C.10,.93 0,.83 .01,.66 L.01,.34 C.01,.28 .01,.23 .02,.20 Z"></path>
                        </clipPath>
                        <clipPath id="about-accent-b" clipPathUnits="objectBoundingBox">
                            <path d="M.03,.23 C.05,.08 .18,.01 .33,.05 C.48,.09 .58,.11 .72,.06 C.87,.01 .98,.12 .99,.28 L.97,.72 C.96,.88 .85,.98 .69,.96 C.54,.94 .45,.90 .30,.95 C.14,1 .02,.88 .02,.72 C.01,.55 .01,.39 .03,.23 Z"></path>
                        </clipPath>
                        <clipPath id="about-accent-c" clipPathUnits="objectBoundingBox">
                            <path d="M.04,.13 C.14,.03 .28,.05 .41,.09 C.55,.13 .69,.02 .83,.08 C.96,.13 1,.25 .97,.40 L.95,.76 C.93,.92 .80,.98 .65,.93 C.51,.89 .40,.99 .23,.95 C.09,.91 .01,.80 .01,.63 L.02,.30 C.02,.22 .02,.17 .04,.13 Z"></path>
                        </clipPath>
                    </defs>
                </svg>
                <div className="about-story">
                    <div className="about-copy">
                        <h2 id="about-heading">
                            A taste of Russia
                            <br />
                            in the UAE
                        </h2>
                        <p>
                            Meridian Alliance supplies Russian sweets and snacks to retailers and
                            distributors in the UAE and abroad. Our range includes creamy Azov milk
                            candies, sugar-dusted fruit jellies, Nevsky Konditer pralines and Parkur
                            Mini bars. Tell us what you’d like to stock and we’ll help you compare
                            case sizes, check availability and plan your order.
                        </p>
                    </div>
                    <figure className="about-photo about-dubai">
                        <img
                            src="/meridian-assets/assets/motion/about/dubai.webp"
                            width="764"
                            height="506"
                            alt="Dubai skyline across the water at sunrise"
                            loading="lazy"
                            decoding="async"
                        />
                    </figure>
                    <figure className="about-photo about-cacao">
                        <img
                            src="/meridian-assets/assets/motion/about/cacao.webp"
                            width="764"
                            height="506"
                            alt="A ripe cacao pod on the tree"
                            loading="lazy"
                            decoding="async"
                        />
                    </figure>
                    <figure className="about-photo about-jellies">
                        <img
                            src="/meridian-assets/assets/motion/about/jellies.webp"
                            width="764"
                            height="506"
                            alt="Sugar-dusted fruit jellies and citrus slices"
                            loading="lazy"
                            decoding="async"
                        />
                    </figure>
                    <figure className="about-photo about-chocolate">
                        <img
                            src="/meridian-assets/assets/motion/about/chocolate.jpg"
                            width="1920"
                            height="1280"
                            alt="Melted chocolate being poured into a mould"
                            loading="lazy"
                            decoding="async"
                        />
                        <span className="about-stamp" aria-hidden="true">
                            <svg viewBox="0 0 200 200" focusable="false">
                                <path
                                    id="about-lettering"
                                    d="M 20 100 A 80 80 0 1 1 180 100 A 80 80 0 1 1 20 100"
                                    fill="none"
                                />
                                <text>
                                    <textPath
                                        href="#about-lettering"
                                        startOffset="25%"
                                        textAnchor="middle"
                                    >
                                        Meridian Alliance
                                    </textPath>
                                </text>
                                <circle
                                    cx="100"
                                    cy="100"
                                    r="71"
                                    fill="white"
                                    stroke="currentColor"
                                    strokeWidth="6"
                                />
                                <circle
                                    cx="100"
                                    cy="100"
                                    r="62"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                />
                            </svg>
                            <img
                                src="/meridian-assets/assets/meridian-logo.svg#symbol"
                                width="100"
                                height="55"
                                alt=""
                                loading="lazy"
                            />
                        </span>
                    </figure>
                    <figure className="about-photo about-wafers">
                        <img
                            src="/meridian-assets/assets/motion/about/wafers.webp"
                            width="764"
                            height="506"
                            alt="Chocolate-coated wafers and hazelnuts"
                            loading="lazy"
                            decoding="async"
                        />
                    </figure>
                    <a
                        className="about-catalogue"
                        href="/meridian-assets/assets/Meridian_Russian_Catalogue_Without_Prices.pdf"
                    >
                        View the catalogue{' '}
                        <svg className="icon" aria-hidden="true">
                            <use href="#icon-right"></use>
                        </svg>
                    </a>
                </div>
            </section>

            {links.length > 0 && (
                <nav className="brand-strip page-width" aria-label="Brands and collections">
                    {links.map(({ id, href, label, labelAr }) => (
                        <a href={href} key={id}>
                            {content?.language === 'ar' && labelAr ? labelAr : label}
                        </a>
                    ))}
                </nav>
            )}
        </>
    );
}
