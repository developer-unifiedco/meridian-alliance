import { CookiePreferences } from '../../js/components/storefront/cookie-preferences';
import { CustomerMenu } from '../../js/components/storefront/customer-menu';
import { StorefrontChat } from '../../js/components/storefront/storefront-chat';
import { WholesalePreview } from './components/WholesalePreview';
import { WholesaleCatalogue } from './components/WholesaleCatalogue';
import { AboutSection } from './components/AboutSection';
import { FaqSection } from './components/FaqSection';
import { IconSprite } from './components/IconSprite';
import { MeridianHero } from './components/MeridianHero';
import { ProductSection } from './components/ProductRails';
import { RangeRibbons } from './components/RangeRibbons';
import { ShopCatalogue } from './components/ShopCatalogue';
import { SiteFooter } from './components/SiteFooter';
import { SiteHeader } from './components/SiteHeader';
import {
    ShoppingCountrySwitch,
    useStandaloneShopping,
    type StorefrontSession,
} from './components/ShoppingCountrySwitch';
import { StorefrontState, useStorefront } from '../../js/hooks/storefront-state';
import { StorefrontSheets } from './components/StorefrontSheets';
import { WholesaleSection } from './components/WholesaleSection';
import { CatalogueProduct } from './components/CataloguePages';
import type { Product } from './catalogue';
import { defaultPages, localText, type PageKey } from '../../js/data/page-management';
import { useStorefrontContent } from './storefront-translation';

function HomeSections() {
    const content = useStorefrontContent();
    const { sections } = content?.pages?.home ?? defaultPages.home;
    const language = content?.language ?? 'en';
    const visible = sections.filter((section) => section.visible);
    const catalogue = visible.find(({ type }) =>
        ['range', 'wholesale-preview', 'products'].includes(type),
    )?.id;

    return visible.map((section) => {
        let block;
        switch (section.type) {
            case 'hero':
                block = <MeridianHero />;
                break;
            case 'ribbons':
                block = <RangeRibbons />;
                break;
            case 'range':
                block =
                    section.productIds === null ? (
                        <div id="range-showcase" hidden />
                    ) : (
                        <ProductSection section={section} language={language} />
                    );
                break;
            case 'products':
                block = (
                    <ProductSection section={section} language={language} />
                );
                break;
            case 'wholesale-preview':
                block = (
                    <WholesalePreview
                        heading={localText(section.title, section.titleAr, language)}
                        productIds={section.productIds}
                    />
                );
                break;
            case 'wholesale-story':
                block = <WholesaleSection />;
                break;
            case 'about':
                block = <AboutSection />;
                break;
            case 'faq':
                block = <FaqSection />;
                break;
        }
        return (
            <div
                key={section.id}
                id={catalogue === section.id ? 'catalogue' : undefined}
                data-page-section={section.id}
                tabIndex={catalogue === section.id ? -1 : undefined}
            >
                {block}
            </div>
        );
    });
}

type HomepageProps = {
    session: StorefrontSession | null;
    wholesalePage?: boolean;
    shopPage?: boolean;
    shopSearch?: string;
    product?: Product;
    preview?: PageKey;
};

export function MeridianHomepage(props: HomepageProps) {
    const { session } = props;
    const shopping = useStandaloneShopping(session);
    const { country } = shopping;
    const readOnly = Boolean(props.preview) || !session;

    return (
        <StorefrontState
            route={window.location.pathname}
            countryCode={country?.current?.code}
            currency={country?.current?.currency}
            customerId={session?.customer?.id}
            readOnly={readOnly}
            loadCatalogue={!props.shopPage}
        >
            <MeridianHomepageContent {...props} shopping={shopping} />
        </StorefrontState>
    );
}

function MeridianHomepageContent({
    wholesalePage = false,
    shopPage = false,
    shopSearch = '',
    product,
    preview,
    shopping,
    session,
}: HomepageProps & { shopping: ReturnType<typeof useStandaloneShopping> }) {
    const { bagCount, toastMessage } = useStorefront();
    const content = useStorefrontContent();
    const fixed = content?.pages?.home.fixed ?? defaultPages.home.fixed;
    const wholesaleHref = shopPage || product ? '/wholesale' : '#wholesale';

    return (
        <>
            <IconSprite />
            <a className="skip-link" href="#main">
                Skip to content
            </a>
            <SiteHeader
                shopPage={shopPage}
                announcementHref={wholesaleHref}
                bagCount={bagCount}
                accountControl={session?.customer && !preview ? <CustomerMenu /> : undefined}
                countryControl={
                    <ShoppingCountrySwitch
                        country={shopping.country}
                        pending={shopping.pending}
                        error={shopping.error}
                        onChange={shopping.changeCountry}
                    />
                }
            />
            <main id="main" className={shopPage ? 'retail-catalogue-main' : undefined} tabIndex={-1} data-storefront-translate="">
                {preview === 'navigation' ? null : product ? (
                    <CatalogueProduct product={product} />
                ) : shopPage ? (
                    <ShopCatalogue search={shopSearch} countryCode={shopping.country?.current?.code} preview={preview === 'shop'} />
                ) : wholesalePage ? (
                    <WholesaleCatalogue />
                ) : (
                    <HomeSections />
                )}
            </main>
            {preview !== 'navigation' &&
                fixed.find(({ id }) => id === 'footer')?.visible !== false && (
                    <div data-page-section="footer">
                        <SiteFooter />
                    </div>
                )}
            {!preview && (
                <CookiePreferences
                    path={product ? '/product' : shopPage ? '/products' : '/'}
                    product={product?.sku}
                />
            )}
            <a className="back-to-top" href="#top" aria-label="Back to top" hidden>
                <svg className="icon" aria-hidden="true">
                    <use href="#icon-down" />
                </svg>
            </a>
            <div className="meridian-shared-sheets">
                <StorefrontSheets
                    shopPage={shopPage}
                    accountControl={session?.customer && !preview ? <CustomerMenu row /> : undefined}
                />
                <p id="feedback" className="sr-only" role="status" />
                <p role="status" className={toastMessage ? 'retail-card-toast' : 'sr-only'}>
                    {toastMessage}
                </p>
            </div>
            {!preview && <StorefrontChat config={session?.chatbot} standalone />}
        </>
    );
}
