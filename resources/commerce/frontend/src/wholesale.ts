import { useSyncExternalStore } from 'react';
import type { Product } from './catalogue';

export type WholesaleProduct = Product & {
    cartonSize: number;
    description?: string | null;
    foodInformation?: Record<string, string>;
    images?: string[];
};
type Group = { id: string; title: string; products: WholesaleProduct[] };
type Country = { value: string; label: string };
type Catalogue = { groups: Group[]; countries: Country[]; contact: string };
type Snapshot = { catalogue: Catalogue | null; error: boolean };

let snapshot: Snapshot = { catalogue: null, error: false };
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export function wholesaleCatalogue() {
    return snapshot.catalogue;
}

export function useWholesale() {
    return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

export function loadWholesale() {
    if (loading) return loading;
    loading = (async () => {
        try {
            const response = await fetch('/wholesale/catalogue', { headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error('Catalogue unavailable');
            const catalogue = await response.json() as Catalogue;
            catalogue.groups = catalogue.groups.map((group) => ({
                ...group,
                products: group.products.map((product) => ({
                    ...product, code: product.sku, categoryId: group.id,
                })),
            }));
            snapshot = { catalogue, error: false };
        } catch {
            snapshot = { ...snapshot, error: true };
        } finally {
            loading = undefined;
            listeners.forEach((listener) => listener());
        }
    })();
    return loading;
}
