import { products } from './catalogue';
import type { ShoppingProduct } from '../../js/data/catalogue';
import type { Choice } from '../../js/components/choice-dropdown';
import { catalogueSortOptions } from '../../js/components/storefront/catalogue-sort';
import shopCollections from './shop-collections.json';
import type { StorefrontContent } from './storefront-translation';

export { shopCollections };

export function applyCatalogueFilters(collections: StorefrontContent['collections']) {
    if (collections) {
        shopCollections.splice(
            0,
            shopCollections.length,
            ...collections.map((collection) => ({
                id: collection.id,
                title: collection.title,
                codes: [...new Set([
                    ...collection.productIds.flatMap((id) => products.filter((product) => product.productId === id)),
                    ...products.filter((product) => product.brandId && collection.brandIds.includes(product.brandId)),
                ].map(({ code }) => code))],
            })),
        );
    }
}

export const legacyShopCategories: Choice[] = [
    { value: 'milk-candies', label: 'Milk candies & hard candy' },
    { value: 'fruit-jellies', label: 'Jelly & fruit confectionery' },
    { value: 'pralines', label: 'Pralines & mini desserts' },
    { value: 'parkur-mini', label: 'Parkur Mini collection' },
    { value: 'chocolate-and-snacks', label: 'Chocolate & snacks' },
];

export function shopHref(category: string) {
    return `/products?${new URLSearchParams({ category })}`;
}

export function readShopLocation(search: string) {
    const params = new URLSearchParams(search);
    const page = params.get('page') ?? '';
    return {
        filters: {
            q: (params.get('q') ?? '').slice(0, 200),
            collection: (params.get('collection') ?? '').slice(0, 255),
            category: (params.get('category') ?? '').slice(0, 255),
            brand: (params.get('brand') ?? '').slice(0, 255),
            sort: catalogueSortOptions.find(({ value }) => value === params.get('sort'))?.value ?? '',
        },
        page: /^\d{1,7}$/.test(page) ? Math.max(1, Math.min(1_000_000, Number(page))) : 1,
    };
}

type ShopCategory = Choice & { slug: string; name: string; parentId: string | null };

export function shopCategoryChoices(categories: ShopCategory[]) {
    const ids = new Set(categories.map(({ value }) => value));
    const children = new Map<string | null, ShopCategory[]>();
    for (const category of categories) {
        const parent = category.parentId && ids.has(category.parentId) ? category.parentId : null;
        const siblings = children.get(parent);
        if (siblings) siblings.push(category);
        else children.set(parent, [category]);
    }

    const choices: (Choice & { slug: string })[] = [];
    const visited = new Set<string>();
    function append(category: ShopCategory, parentLabel?: string, depth = 0) {
        if (visited.has(category.value)) return;
        visited.add(category.value);
        const { value, slug, name: label } = category;
        choices.push({
            value,
            slug,
            label,
            parentLabel,
            depth,
            keywords: parentLabel ? [parentLabel] : undefined,
        });
        for (const child of children.get(value) ?? []) append(child, label, depth + 1);
    }

    for (const root of children.get(null) ?? []) append(root);
    for (const category of categories) append(category);
    return choices;
}

export type ShopFilters = ReturnType<typeof readShopLocation>['filters'];

export type ShopPage = {
    products: ShoppingProduct[];
    page: number;
    lastPage: number;
    total: number;
    from: number | null;
    to: number | null;
    collections: { id: string; title: string }[];
    brands: (Choice & { slug: string; name: string })[];
    categories: ShopCategory[];
};
