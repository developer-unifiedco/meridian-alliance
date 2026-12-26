import type { MegaMenuTab } from '../../../js/data/mega-menu';
import { hasMegaMenuPanel } from '../../../js/data/mega-menu';
import type { StorefrontLanguage } from '../storefront-translation';

function translated(
    language: StorefrontLanguage,
    english: string | null | undefined,
    arabic?: string | null,
) {
    return language === 'ar' && arabic?.trim() ? arabic : english;
}

function MenuContent({
    tab,
    language,
    mobile,
}: {
    tab: MegaMenuTab;
    language: StorefrontLanguage;
    mobile: boolean;
}) {
    const promo = tab.promo;
    const footer = tab.footerLink;
    const overview = translated(
        language,
        tab.overviewLabel,
        tab.overviewLabelAr,
    ) || translated(language, tab.label, tab.labelAr);
    const footerText = translated(language, tab.footerText, tab.footerTextAr);
    return (
        <div
            className={
                mobile
                    ? 'mobile-menu-content'
                    : 'page-width mega-inner managed-menu-inner'
            }
        >
            <div className="mega-links">
                {tab.href && <a href={tab.href}>{overview}</a>}
                <div className="mega-groups">
                    {tab.columns.map((column) => (
                        <div className="mega-group" key={column.id}>
                            <p>
                                {translated(language, column.title, column.titleAr)}
                            </p>
                            <ul>
                                {column.links.map((link) => (
                                    <li key={link.id}>
                                        <a href={link.href}>
                                            {translated(
                                                language,
                                                link.label,
                                                link.labelAr,
                                            )}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                    {(footer || footerText) && (
                        <div className="mega-group">
                            {footerText && <p>{footerText}</p>}
                            {footer && (
                                <a href={footer.href}>
                                    {translated(
                                        language,
                                        footer.label,
                                        footer.labelAr,
                                    )}
                                </a>
                            )}
                        </div>
                    )}
                </div>
            </div>
            {promo && (
                <a className="mega-tile" href={promo.href}>
                    <span className="mega-media">
                        <img
                            src={promo.image}
                            alt=""
                            width={640}
                            height={420}
                            loading="lazy"
                        />
                    </span>
                    <strong>
                        {translated(language, promo.title, promo.titleAr)}
                    </strong>
                    {translated(language, promo.action, promo.actionAr) && (
                        <span className="mega-cta">
                            {translated(language, promo.action, promo.actionAr)}
                        </span>
                    )}
                </a>
            )}
        </div>
    );
}

export function ManagedMenu({
    tabs,
    language,
    mobile = false,
}: {
    tabs: MegaMenuTab[];
    language: StorefrontLanguage;
    mobile?: boolean;
}) {
    return tabs.map((tab) => {
        const label = translated(language, tab.label, tab.labelAr);
        const id = 'mega-managed-' + tab.id;
        if (!hasMegaMenuPanel(tab))
            return (
                <a key={tab.id} href={tab.href} data-managed-tab={id}>
                    {label}
                </a>
            );
        if (mobile) {
            return (
                <details key={tab.id} data-mobile-menu={id}>
                    <summary>
                        {label}
                        <svg className="icon" aria-hidden="true">
                            <use href="#icon-down" />
                        </svg>
                    </summary>
                    <MenuContent tab={tab} language={language} mobile />
                </details>
            );
        }
        return (
            <div className="nav-item" key={tab.id}>
                <button
                    className="nav-toggle"
                    type="button"
                    aria-expanded="false"
                    aria-controls={id}
                >
                    {label}
                </button>
                <div id={id} className="mega-panel" inert>
                    <MenuContent tab={tab} language={language} mobile={false} />
                </div>
            </div>
        );
    });
}
