export type MenuDestination = { label: string; labelAr?: string | null; href: string };

export type MegaMenuColumn = {
    id: string;
    title: string;
    titleAr?: string | null;
    links: (MenuDestination & { id: string })[];
};

export type MegaMenuTab = MenuDestination & {
    id: string;
    overviewLabel: string;
    overviewLabelAr?: string | null;
    columns: MegaMenuColumn[];
    promo: {
        title: string;
        titleAr?: string | null;
        action: string | null;
        actionAr?: string | null;
        href: string;
        image: string;
    } | null;
    footerText: string;
    footerTextAr?: string | null;
    footerLink: MenuDestination | null;
};

export function hasMegaMenuPanel(tab: MegaMenuTab) {
    return Boolean(
        tab.columns.length || tab.promo || tab.footerText || tab.footerLink,
    );
}
