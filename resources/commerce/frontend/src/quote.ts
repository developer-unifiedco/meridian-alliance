import { useSyncExternalStore } from 'react';
import { products } from './catalogue';

const storageKey = 'meridian-quote-v1';
const listeners = new Set<() => void>();
const oldCodes = new Map(products.map((product) => [product.code, product.sku]));

function restore(): Map<string, number> {
    try {
        const entries = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
        return new Map(
            entries.filter(
                (row: unknown) =>
                    Array.isArray(row) &&
                    typeof row[0] === 'string' &&
                    row[0].length > 0 &&
                    row[0].length <= 64 &&
                    Number.isInteger(row[1]) &&
                    row[1] > 0 &&
                    row[1] <= 999,
            ).map(([code, quantity]: [string, number]) => [oldCodes.get(code) ?? code, quantity]),
        );
    } catch {
        return new Map();
    }
}

let quantities = restore();
export function subscribeQuote(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
export function useQuote() {
    return useSyncExternalStore(
        subscribeQuote,
        () => quantities,
        () => quantities,
    );
}
export function cartonCount() {
    return [...quantities.values()].reduce((total, count) => total + count, 0);
}
function update(next: Map<string, number>) {
    quantities = next;
    listeners.forEach((listener) => listener());
}
function save(next: Map<string, number>) {
    try {
        localStorage.setItem(storageKey, JSON.stringify([...next]));
    } catch {
        // The current page can still hold a quote if storage is unavailable.
    }
    update(next);
}
export function setCartons(sku: string, count: number) {
    if (!Number.isInteger(count)) return;
    const next = new Map(quantities);
    if (count > 0) next.set(sku, Math.min(999, count));
    else next.delete(sku);
    save(next);
}
export function addCartons(sku: string, count: number) {
    setCartons(sku, (quantities.get(sku) ?? 0) + count);
}
export function removeUnavailableCartons(available: Set<string>) {
    save(new Map([...quantities].filter(([sku]) => available.has(sku))));
}
export function clearSubmittedQuote(submitted: Map<string, number>) {
    if (submitted === quantities) save(new Map());
}
if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
        if (event.key === storageKey || event.key === null) update(restore());
    });
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) update(restore());
    });
}
