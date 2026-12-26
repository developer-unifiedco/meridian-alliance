import type { BagItem, ProductId } from '../data/catalogue';

export const bagLimit = 100;

export function readStorage<T>(
    key: string,
    fallback: T,
    previousKey: string,
): T {
    if (typeof window === 'undefined') return fallback;

    try {
        const raw =
            window.localStorage.getItem(key) ??
            window.localStorage.getItem(previousKey);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
}

export function isProductId(id: unknown): id is ProductId {
    return typeof id === 'string' && /^catalogue:[1-9]\d*$/.test(id);
}

export function consolidateBag(items: BagItem[]) {
    const lines = new Map<string, BagItem>();
    for (const item of items) {
        const key = [item.id, item.variantId].join(':');
        const existing = lines.get(key);
        lines.set(
            key,
            existing
                ? {
                      ...existing,
                      ...item,
                      quantity: Math.min(99, existing.quantity + item.quantity),
                  }
                : item,
        );
    }
    return Array.from(lines.values()).slice(0, bagLimit);
}

export function readStoredBag(): BagItem[] {
    const saved = readStorage<unknown>('nm-bag', [], 'zyluna-bag');
    if (!Array.isArray(saved)) return [];

    return consolidateBag(
        saved
            .filter(
                (item) =>
                    item &&
                    isProductId(item.id) &&
                    Number.isInteger(item.quantity) &&
                    item.quantity > 0,
            )
            .map((item) => ({
                id: item.id,
                variantId:
                    Number.isSafeInteger(item.variantId) && item.variantId > 0
                        ? item.variantId
                        : undefined,
                quantity: Math.min(99, item.quantity),
                productName:
                    typeof item.productName === 'string'
                        ? item.productName
                        : undefined,
                variantName:
                    typeof item.variantName === 'string'
                        ? item.variantName
                        : undefined,
            })),
    );
}
