import defaults from '../../data/homepage.json';
import tileSources from '../../data/homepage-tile-sources.json';
import palette from '../../data/homepage-palette.json';
import type {
    ProductVariant,
    StoreCatalogue,
    ShoppingProduct,
} from './catalogue';

export { palette };
export const catalogueSources = {
    products: 'Products',
    collections: 'Collections',
    categories: 'Categories',
    brands: 'Brands',
};
export const sources = { editorial: 'Editorial content', ...catalogueSources };
export function defaultTileSource(layout: string) {
    return Object.hasOwn(tileSources, layout)
        ? (tileSources[
              layout as keyof typeof tileSources
          ] as keyof typeof catalogueSources)
        : undefined;
}
export type Source = keyof typeof sources;
export type Item = {
    record?: number;
    sample?: number;
    label?: string;
    detail?: string;
    image?: string;
    href?: string;
    style?: string;
    group?: string;
};
export type Section = {
    id: string;
    name: string;
    layout: string;
    fields: Record<string, string>;
    items: Item[];
    source: Source;
    background: string;
    tileBackground?: boolean;
    frostedLabels?: boolean;
    groups: string[];
};
export type Homepage = {
    title: string;
    description: string;
    sections: Section[];
};

export function homepageHref(
    homepage: Homepage,
    section: string,
    fallback: string,
) {
    return homepage.sections.some(({ id }) => id === section)
        ? '#' + section
        : fallback;
}
export type CatalogueCard = {
    currency?: string | null;
    compareAt?: number | null;
    value: string;
    category?: string;
    size?: string;
    variants?: ProductVariant[];
    label: string;
    detail: string;
    image: string;
    href: string;
    price: number | null;
};
export type Records = Record<string, CatalogueCard>;
export const templates: Section[] = defaults.sections.map((section) => ({
    ...section,
    source: 'editorial',
    fields: Object.fromEntries(
        Object.entries(section.fields).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
        ),
    ),
}));
export type DisplayItem = {
    label: string;
    detail: string;
    image: string;
    href: string;
    style: string;
    group: string;
    price?: number | null;
    currency?: string | null;
    compareAt?: number | null;
    product?: ShoppingProduct;
};
export function shoppingProductFromCard(record: CatalogueCard): ShoppingProduct {
    return {
        id: `catalogue:${Number(record.value)}`,
        href: record.href,
        name: record.label,
        brand: record.detail || '',
        image: record.image,
        category: record.category || '',
        size: record.size || '',
        variants: record.variants ?? [],
        price: record.price,
        currency: record.currency,
    };
}

export function displayItem(
    section: Section,
    item: Item,
    records: Records,
): DisplayItem | null {
    if (section.source !== 'editorial') {
        const record = records[section.source + ':' + item.record];
        return record
            ? {
                  ...record,
                  image: item.image || record.image,
                  product:
                      section.source === 'products'
                          ? shoppingProductFromCard(record)
                          : undefined,
                  style: '',
                  group: item.group || '',
              }
            : null;
    }
    if (item.sample) return null;
    return {
        label: item.label || '',
        detail: item.detail || '',
        image: item.image || '',
        href: item.href || '',
        style: item.style || '',
        group: item.group || '',
    };
}

// Published record selections and custom editorial tiles keep their CMS order.
export function catalogueTiles(
    section: Section,
    catalogue: StoreCatalogue | null,
): DisplayItem[] | null {
    if (
        section.source !== 'editorial' ||
        !section.items.length ||
        !section.items.every((item) => item.sample)
    )
        return null;
    if (!catalogue) return [];
    const limit = section.items.length;
    const productTile = (p: ShoppingProduct, group = ''): DisplayItem => ({
        product: p,
        label: p.name,
        detail: p.brand,
        image: p.image,
        price: p.price,
        group,
        style: '',
        href: p.href,
    });
    switch (section.layout) {
        case 'tabs':
            return section.groups.flatMap((group, i) => {
                // The original CMS tabs can be renamed independently of their category.
                const category = group === 'Perfumes' ? 'Fragrance' : group;
                const original = templates.find((t) => t.layout === 'tabs')
                    ?.groups[i];
                const matches = catalogue.products.filter(
                    (p) => p.category === category,
                );
                const items = matches.length
                    ? matches
                    : catalogue.products.filter(
                          (p) =>
                              p.category ===
                              (original === 'Perfumes'
                                  ? 'Fragrance'
                                  : original),
                      );
                return items
                    .slice(
                        0,
                        section.items.filter((item) => item.group === group)
                            .length || Math.ceil(limit / section.groups.length),
                    )
                    .map((p) => productTile(p, group));
            });
        case 'shelf':
        case 'spotlight': {
            const collectionSlug =
                section.layout === 'spotlight'
                    ? 'the-fragrance-edit'
                    : section.id === 'trending'
                      ? 'trending-now'
                      : section.id;
            const collection = catalogue.collections.find(
                (c) => c.slug === collectionSlug,
            );
            const byId = new Map(catalogue.products.map((p) => [p.id, p]));
            const curated = collection
                ? collection.productIds.flatMap((id) => byId.get(id) ?? [])
                : [];
            const items = curated.length
                ? curated
                : section.layout === 'spotlight'
                  ? catalogue.products.filter((p) => p.category === 'Fragrance')
                  : catalogue.products;
            return items.slice(0, limit).map((p) => productTile(p));
        }
        default:
            return null;
    }
}
