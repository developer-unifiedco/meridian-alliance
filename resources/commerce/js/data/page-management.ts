import defaults from '../../data/page-layout.json';
import type { MegaMenuTab } from './mega-menu';
import type { RangeSettings } from './range-showcase';

export type PageKey = 'home' | 'navigation' | 'shop';
export type Language = 'en' | 'ar';
export type Translation = Record<Language, string>;
export type SectionText = Record<string, Translation>;
export type ScopeCopy = Record<string, Record<string, string>>;

export type HomeSection = {
    id: string;
    type: string;
    visible: boolean;
    title: string;
    titleAr: string;
    productIds: number[] | null;
    copy: SectionText;
    showcase?: RangeSettings;
};

export type HomeSettings = { sections: HomeSection[]; fixed: HomeSection[] };
export type ShopFilter = 'q' | 'category' | 'brand' | 'sort';
export type ShopSettings = {
    title: string;
    titleAr: string;
    collections: string[] | null;
    filters: ShopFilter[];
    copy: SectionText;
};
export type NavbarLink = {
    id: string;
    label: string;
    labelAr?: string | null;
    href: string;
};
export type NavigationSettings = {
    links: NavbarLink[] | null;
    copy: SectionText;
};
export type PageSettings = {
    home: HomeSettings;
    navigation: NavigationSettings;
    shop: ShopSettings;
};
export type PageSectionCopy = {
    key: string;
    source: string;
    english: string;
    arabic: string;
    sections: Record<string, { order: number; field: string }>;
};

export const shopFilterLabels: Record<ShopFilter, string> = {
    q: 'Search',
    category: 'Category',
    brand: 'Brand',
    sort: 'Sort by',
};

const sectionDefaults = (
    rows: { id: string; type: string; title?: string; titleAr?: string }[],
): HomeSection[] =>
    rows.map(({ id, type, title, titleAr }) => ({
        id,
        type,
        visible: true,
        title: title ?? '',
        titleAr: titleAr ?? '',
        productIds: null,
        copy: {},
    }));

export const defaultPages: PageSettings = {
    home: {
        sections: sectionDefaults(defaults.sections),
        fixed: sectionDefaults(defaults.fixedSections),
    },
    navigation: defaults.navigation,
    shop: { ...defaults.shop, filters: ['q', 'category', 'brand', 'sort'] },
};

export const pageDefinitions = defaults;
export const previewOrigin = 'meridian-page-preview';

export type PreviewDraft = {
    type: typeof previewOrigin;
    page: PageKey;
    language: Language;
    focus?: string;
    rangeSlide?: string;
    settings?: HomeSettings | ShopSettings | NavigationSettings;
    sectionCopy?: ScopeCopy;
    megaMenu?: MegaMenuTab[];
    useCatalogueMenu?: boolean;
    mobile?: boolean;
};

export function localText(
    english: string,
    arabic: string | null | undefined,
    language: Language,
) {
    return language === 'ar' && arabic?.trim() ? arabic : english;
}
