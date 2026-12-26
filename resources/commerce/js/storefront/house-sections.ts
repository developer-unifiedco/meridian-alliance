import type { Records } from '@/data/homepage';
import { productAssetUrl, type ShoppingProduct } from '@/data/catalogue';
import type { Fragrance } from './fragrances';
import type { HouseCatalogue, HouseHomepage } from './homepage-content';

export type EditTemplate = keyof HouseHomepage['edits'];
export type SectionTemplate =
    | 'hero'
    | 'categories'
    | 'featured'
    | 'families'
    | 'lookbook'
    | EditTemplate;
export type SectionSource = 'preset' | 'products' | 'categories' | 'collections';
export type SectionItem = { record: string; label?: string; detail?: string; image?: string };
export type SectionContent = Record<string, unknown>;

export type HouseSection = {
    id: string;
    template: SectionTemplate;
    name: string;
    anchor: string;
    occasionAnchor?: string;
    source: SectionSource;
    items: SectionItem[];
    content?: SectionContent;
};
export type HousePreset = { id: string; name: string; sections: HouseSection[] };

export const occasions = new Set<SectionTemplate>(['daily-wear', 'date-night', 'party']);

export function templateContent(page: HouseHomepage, template: SectionTemplate): SectionContent {
    if (template === 'featured') return page.spotlight;
    if (template === 'lookbook') return page.community;
    if (template === 'hero' || template === 'families' || template === 'categories')
        return page[template];
    return page.edits[template];
}

function isRecord(value: unknown): value is SectionContent {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function sectionContent(page: HouseHomepage, section: HouseSection): SectionContent {
    const merge = (base: SectionContent, draft: SectionContent): SectionContent =>
        Object.fromEntries(
            Object.entries(base).map(([key, original]) => {
                const replacement = draft[key];
                return [
                    key,
                    isRecord(original) && isRecord(replacement)
                        ? merge(original, replacement)
                        : (replacement ?? original),
                ];
            }),
        );

    return merge(templateContent(page, section.template), section.content ?? {});
}

export function sectionText(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

export function sectionTitle(content: SectionContent) {
    return [sectionText(content.title || content.name), sectionText(content.accent)]
        .filter(Boolean)
        .join(' ');
}

export function sectionHref(href: string, sections: HouseSection[]) {
    if (!href.startsWith('#') && !href.startsWith('/#')) return href;
    const hash = href.replace(/^\/?#/, '');
    // Template links follow the original section when its anchor changes.
    const target =
        hash === 'occasions'
            ? sections.find((section) => section.id === 'categories')?.occasionAnchor
            : sections.find((section) => section.id === hash)?.anchor;
    return target ? href.replace(/#[^#]*$/, '#' + target) : href;
}

export function toFragrance(product: ShoppingProduct): Fragrance {
    const family = product.family ?? '';
    const notes = product.notes ?? ['', '', ''];
    return {
        id: product.id,
        name: product.name,
        family,
        notes,
        image: productAssetUrl(product.image),
        product: { ...product, family, notes },
    };
}

export function houseProducts(homepage: HouseHomepage, catalogue: HouseCatalogue): Fragrance[] {
    return catalogue.connected
        ? catalogue.products.map(toFragrance)
        : Object.entries(homepage.products).map(([id, product]) => ({
              id,
              name: product.name,
              family: product.family,
              notes: [product.topNote, product.heartNote, product.baseNote],
              image: product.image,
          }));
}

export function selectedCards(section: HouseSection, records: Records) {
    return section.items.flatMap((item) => {
        const record = records[`${section.source}:${item.record}`];
        if (!record) return [];
        return [
            {
                ...record,
                item,
                label: item.label || record.label,
                detail: item.detail || record.detail,
                image: item.image || record.image,
            },
        ];
    });
}
