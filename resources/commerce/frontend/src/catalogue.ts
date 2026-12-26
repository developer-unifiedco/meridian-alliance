import groups from './catalogue.json';
import type { StorefrontContent } from './storefront-translation';
import type { RetailPack } from '../../js/data/catalogue';

const original = groups.map(({ products, ...group }) => ({
    ...group,
    products: products.map((product) => ({
        ...product,
        brand: group.brand,
        category: group.title,
        categoryId: group.id,
        image: `/meridian-assets/assets/catalogue/${product.code}.webp`,
    })),
}));

export type Product = (typeof original)[number]['products'][number] & RetailPack & {
    brandKey?: string;
    productId?: number;
    brandId?: number;
    brandDescription?: string | null;
    description?: string | null;
    useCases?: string | null;
    foodInformation?: Record<string, string>;
    active?: boolean;
    isDefault?: boolean;
};

export const catalogue: (Omit<(typeof original)[number], 'products'> & {
    products: Product[];
})[] = original;
export const products = catalogue.flatMap((group) => group.products);

export function applyCatalogueContent(content: StorefrontContent['catalogue']) {
    if (!content) return;
    const known = new Set(products.map(({ sku }) => sku));
    for (const product of products) {
        const managed = content[product.sku];
        if (!managed) continue;

        product.brandKey = managed.brandKey || product.brand;
        product.brand = managed.brand || product.brand;
        product.category = managed.category || product.category;
        product.name = managed.name || product.name;
        product.productId = managed.id;
        product.brandId = managed.brandId;
        product.brandDescription = managed.brandDescription;
        product.description = managed.description;
        product.useCases = managed.useCases;
        product.foodInformation = managed.foodInformation;
        product.image = managed.image || product.image;
        product.active = managed.active;
        product.isDefault = managed.isDefault;
        product.retailUnit = managed.retailUnit;
        product.unitsPerPack = managed.unitsPerPack;
        product.unitWeightGrams = managed.unitWeightGrams;
        product.netWeightGrams = managed.netWeightGrams;
    }

    for (const [sku, item] of Object.entries(content)) {
        if (known.has(sku) || !item.active || !item.name) continue;
        const categoryId = 'category-' + item.categoryId;
        const product: Product = {
            sku,
            categoryId,
            code: sku.replace(/^MA-/, ''),
            name: item.name,
            productId: item.id,
            brandId: item.brandId,
            brandDescription: item.brandDescription,
            category: item.category ?? '',
            brand: item.brand ?? '',
            brandKey: item.brandKey ?? '',
            description: item.description,
            useCases: item.useCases,
            foodInformation: item.foodInformation,
            image: item.image ?? '',
            isDefault: item.isDefault,
            retailUnit: item.retailUnit,
            unitsPerPack: item.unitsPerPack,
            unitWeightGrams: item.unitWeightGrams,
            netWeightGrams: item.netWeightGrams,
            pack: item.pack,
            weight: item.weight,
        };
        let group = catalogue.find(({ id }) => id === categoryId);
        if (!group) {
            group = {
                id: categoryId,
                title: product.category || 'Other products',
                brand: product.brand,
                products: [],
            };
            catalogue.push(group);
        }
        group.products.push(product);
        products.push(product);
    }
}

export function productHref(product: Product) {
    if (product.productId && !/^MA-[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(product.sku)) {
        return `/discover/products/${product.productId}`;
    }
    return `/products/${encodeURIComponent(product.sku)}`;
}

export function selectedProducts(ids: number[]) {
    const byId = new Map<number, Product>();
    for (const product of products) {
        if (!product.productId || product.active === false) continue;
        if (product.isDefault || !byId.has(product.productId)) byId.set(product.productId, product);
    }
    return ids.flatMap((id) => {
        const product = byId.get(id);
        return product ? [product] : [];
    });
}

export function oneCardPerProduct(items: Product[]) {
    const cards = new Map<number | string, Product>();
    for (const product of items) {
        const key = product.productId ?? product.sku;
        if (!cards.has(key) || product.isDefault) cards.set(key, product);
    }

    return [...cards.values()];
}
