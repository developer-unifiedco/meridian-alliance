import {
    localText,
    type NavbarLink,
    type Language,
} from '../../../js/data/page-management';

export function NavbarLinks({
    links,
    language = 'en',
    shopPage,
}: {
    links: NavbarLink[];
    language?: Language;
    shopPage: boolean;
}) {
    const canonical = links.find((link) => link.href === '/products') ?? links.find((link) => link.href === '/shop');
    return links.filter((link) => !['/products', '/shop'].includes(link.href) || link === canonical).map(({ id, href, label, labelAr }) => (
        <a
            key={id}
            href={href.replace(/^\/shop(?=$|[?#])/, '/products')}
            aria-current={canonical?.id === id && shopPage ? 'page' : undefined}
        >
            {localText(label, labelAr, language)}
        </a>
    ));
}
