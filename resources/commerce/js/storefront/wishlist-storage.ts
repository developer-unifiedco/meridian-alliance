import { useSyncExternalStore } from 'react';
import type { ProductId, ShoppingProduct } from '../data/catalogue';
import { isProductId, readStorage } from './bag-storage';

export type WishlistKey = ProductId | `sku:${string}`;

const storageKey = 'nm-wishes';
const previousKey = 'zyluna-wishes';
const empty: WishlistKey[] = [];
const listeners = new Set<() => void>();
let saved: WishlistKey[] | undefined;

function readWishlist() {
    const value = readStorage<unknown>(storageKey, empty, previousKey);
    return Array.isArray(value)
        ? value.filter(
              (key): key is WishlistKey =>
                  isProductId(key) || (typeof key === 'string' && key.startsWith('sku:')),
          )
        : empty;
}

function snapshot() {
    return (saved ??= readWishlist());
}

function publish() {
    listeners.forEach((listener) => listener());
}

function sync(event: StorageEvent) {
    if (event.key === null || event.key === storageKey || event.key === previousKey) {
        saved = readWishlist();
        publish();
    }
}

function subscribe(listener: () => void) {
    if (listeners.size === 0) window.addEventListener('storage', sync);
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
            window.removeEventListener('storage', sync);
        }
    };
}

export function useWishlistKeys() {
    return useSyncExternalStore(subscribe, snapshot, () => empty);
}

export function skuWishKey(sku: string): WishlistKey {
    return `sku:${sku}`;
}

export function productWishKeys(product: Pick<ShoppingProduct, 'id' | 'skus'>): WishlistKey[] {
    return [product.id, ...(product.skus ?? []).map(skuWishKey)];
}

export function toggleWishlist(keys: readonly WishlistKey[]) {
    const primary = keys[0];
    if (!primary) return;

    const current = snapshot();
    saved = keys.some((key) => current.includes(key))
        ? current.filter((key) => !keys.includes(key))
        : [...current, primary];

    try {
        window.localStorage.setItem(storageKey, JSON.stringify(saved));
        window.localStorage.removeItem(previousKey);
    } catch {
        // The controls still update when storage is unavailable.
    }
    publish();
}
