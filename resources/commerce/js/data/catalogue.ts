import type { CatalogueCard } from './homepage';
import type { MegaMenuTab } from './mega-menu';

export type ProductId = `catalogue:${number}`;
export type RetailPack = {
    retailUnit?: 'piece' | 'pack' | null;
    unitsPerPack?: number | null;
    unitWeightGrams?: number | null;
    netWeightGrams?: number | null;
};
export type ProductVariant = RetailPack & {
    id: number;
    sku?: string | null;
    name: string;
    price: number;
    compareAt?: number | null;
    currency?: string | null;
    available?: boolean;
};

export function formatNetWeight(grams?: number | null) {
    if (!grams) return undefined;
    const kilograms = grams >= 1000;
    return new Intl.NumberFormat(undefined, {
        style: 'unit',
        unit: kilograms ? 'kilogram' : 'gram',
    }).format(kilograms ? grams / 1000 : grams);
}

export function packBreakdown({ retailUnit, unitsPerPack, unitWeightGrams }: RetailPack) {
    if (retailUnit !== 'pack' || !unitsPerPack || unitsPerPack < 2 || !unitWeightGrams) return undefined;
    return `${new Intl.NumberFormat().format(unitsPerPack)} × ${formatNetWeight(unitWeightGrams)}`;
}

export function retailVariantLabel(variant: ProductVariant) {
    const size = packBreakdown(variant) ?? formatNetWeight(variant.netWeightGrams);
    const compact = (value: string) => value.toLowerCase().replace(/\s/g, '').replace(/x/g, '×');
    return size && !compact(variant.name).includes(compact(size))
        ? `${size} · ${variant.name}`
        : variant.name;
}
export type ShoppingProduct = {
    id: ProductId;
    skus?: string[];
    href: string;
    brand: string;
    brandId?: string;
    name: string;
    category: string;
    subcategory?: string;
    categoryIds?: string[];
    featured?: boolean;
    searchText?: string;
    price: number | null;
    currency?: string | null;
    size: string;
    variants: ProductVariant[];
    image: string;
    badge?: string | null;
    concern?: string | null;
    family?: string;
    notes?: [string, string, string];
};
export type StoreCatalogue = {
    countryCode: string | null;
    currency: string | null;
    megaMenu?: MegaMenuTab[] | null;
    products: ShoppingProduct[];
    categories: (CatalogueCard & { slug: string; parentId: string | null })[];
    brands: (CatalogueCard & { slug: string; featured: boolean })[];
    collections: (CatalogueCard & { slug: string; productIds: ProductId[] })[];
};
export type BagItem = {
    id: ProductId;
    variantId?: number;
    quantity: number;
    productName?: string;
    variantName?: string;
};

export function productAssetUrl(image: string): string {
    if (!image || /^(?:https?:\/\/|\/)/i.test(image)) return image;
    return `/commerce-assets/${image.replaceAll('%', '%25')}`;
}

export function productVariantHref(href: string, variantId?: number): string {
    return variantId === undefined ? href : `${href}?variant=${variantId}`;
}

export function normalizeSearch(value: string): string {
    return value
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[’']/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
        .replace(/moisturi[sz]er/g, 'moisturizer');
}

