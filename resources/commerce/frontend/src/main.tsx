import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { PageNavigationProgress } from '../../js/components/page-navigation-progress';
import { MeridianWordmark } from './components/MeridianWordmark';
import { loadStorefrontSession } from './components/ShoppingCountrySwitch';
import { applyCatalogueContent, catalogue, productHref, products } from './catalogue';
import { loadStorefrontContent } from './storefront-translation';
import { applyCatalogueFilters } from './shopCatalogue';
import { MeridianHomepage } from './MeridianHomepage';
import { initializeStorefront } from './storefront-interactions.js';
import { loadWholesale } from './wholesale';
import { loadPageMotion, startPagePreview } from './page-preview';
import { setRangeContent } from './range-content';

async function start() {
    const container = document.getElementById('root');
    if (!container) throw new Error('Meridian homepage root is missing.');
    const root = createRoot(container);
    const path = window.location.pathname.replace(/\/$/, '');
    const preview = path.match(/^\/admin\/page-preview\/(home|navigation|shop)$/)?.[1];
    if (preview === 'home' || preview === 'navigation' || preview === 'shop') {
        startPagePreview(preview, root);
        return;
    }

    const intro =
        !path &&
        !window.location.hash &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? (
            <MeridianWordmark />
        ) : undefined;

    function render(page?: ReactNode) {
        root.render(
            <>
                <PageNavigationProgress initializing={!page} intro={intro} />
                {page}
            </>,
        );
    }

    render();
    const shopPage = path === '/products';
    const [content, session] = await Promise.all([
        loadStorefrontContent(!shopPage).catch(() => undefined),
        loadStorefrontSession().catch(() => null),
    ]);
    applyCatalogueContent(content?.catalogue);
    applyCatalogueFilters(content?.collections);
    const wholesalePage = path === '/wholesale';
    const product = products.find((item) => productHref(item) === path);
    // The original motion controller initializes against the mounted React sections.
    flushSync(() =>
        render(
            <MeridianHomepage
                session={session}
                wholesalePage={wholesalePage}
                shopPage={shopPage}
                shopSearch={window.location.search}
                product={product}
            />,
        ),
    );
    initializeStorefront(catalogue, wholesalePage, {
        loadSearchCatalogue: shopPage ? async () => {
            const content = await loadStorefrontContent(true);
            applyCatalogueContent(content.catalogue);
        } : undefined,
    });
    void loadWholesale();

    if (product) {
        document.title = `${product.name} | Meridian Alliance`;
    } else if (wholesalePage) {
        document.title = 'Wholesale catalogue | Meridian Alliance';
    } else if (!shopPage) {
        if (document.querySelector('.home-hero, #range-showcase, #assortment, .about-story')) {
            setRangeContent(content);
            void loadPageMotion();
        }
    }
}

void start();
