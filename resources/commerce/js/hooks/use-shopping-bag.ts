import { useCallback, useEffect, useRef, useState } from 'react';
import type { BagItem } from '../data/catalogue';
import { bagLimit, readStorage, readStoredBag } from '../storefront/bag-storage';

type UpdateBag = (items: BagItem[]) => BagItem[];
type BagRequest = { requestId: string; changes: BagItem[] };
const pendingImportKey = 'nm-bag-import';

function lineKey({ id, variantId }: BagItem) {
    return `${id}:${variantId ?? ''}`;
}

function changesBetween(previous: BagItem[], next: BagItem[]) {
    const changes = new Map(
        previous.map((line) => [lineKey(line), { ...line, quantity: -line.quantity }]),
    );
    for (const line of next) {
        const key = lineKey(line);
        changes.set(key, { ...line, quantity: line.quantity + (changes.get(key)?.quantity ?? 0) });
    }
    return [...changes.values()].filter(({ quantity }) => quantity !== 0);
}

function applyChanges(base: BagItem[], changes: BagItem[]) {
    const lines = new Map(base.map((line) => [lineKey(line), line]));
    for (const line of changes) {
        const key = lineKey(line);
        const quantity = Math.min(99, (lines.get(key)?.quantity ?? 0) + line.quantity);
        if (quantity <= 0) lines.delete(key);
        else lines.set(key, { ...line, quantity });
    }
    return [...lines.values()].slice(0, bagLimit);
}

function saveGuestBag(items: BagItem[]) {
    try {
        localStorage.setItem('nm-bag', JSON.stringify(items));
        localStorage.removeItem('zyluna-bag');
    } catch {
        // Shopping still works for the current page when storage is unavailable.
    }
}

function guestImport(): BagRequest | null {
    const pending = readStorage<BagRequest | null>(pendingImportKey, null, pendingImportKey);
    if (pending && Array.isArray(pending.changes) && typeof pending.requestId === 'string')
        return pending;
    const changes = readStoredBag();
    if (!changes.length) return null;

    const request = { requestId: crypto.randomUUID(), changes };
    try {
        localStorage.setItem(pendingImportKey, JSON.stringify(request));
    } catch {
        // The same request is retained in memory for retries.
    }
    return request;
}

function clearImported(request: BagRequest) {
    try {
        const pending = readStorage<BagRequest | null>(pendingImportKey, null, pendingImportKey);
        if (pending?.requestId !== request.requestId) return;
        saveGuestBag(
            applyChanges(
                readStoredBag(),
                request.changes.map((line) => ({ ...line, quantity: -line.quantity })),
            ),
        );
        localStorage.removeItem(pendingImportKey);
    } catch {
        // The server deduplicates requests if the browser still has the import.
    }
}

async function fetchAccountBag(request: BagRequest | null): Promise<BagItem[]> {
    const token = document.cookie
        .split('; ')
        .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
        ?.slice(11);
    const headers = new Headers({ Accept: 'application/json' });
    if (token) headers.set('X-XSRF-TOKEN', decodeURIComponent(token));
    else
        headers.set(
            'X-CSRF-TOKEN',
            document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '',
        );

    const body =
        request &&
        JSON.stringify({
            requestId: request.requestId,
            changes: request.changes.map(({ id, variantId, quantity }) => ({
                productId: Number(id.slice('catalogue:'.length)),
                variantId: variantId ?? null,
                quantity,
            })),
        });
    if (body) headers.set('Content-Type', 'application/json');

    const response = await fetch('/storefront/account-bag', {
        method: body ? 'POST' : 'GET',
        headers,
        body,
        keepalive: Boolean(body),
    });
    if (!response.ok) throw new Error('Could not sync the shopping bag');
    const result: { items: BagItem[] } = await response.json();
    return result.items;
}

export function useShoppingBag(customerId?: number | string | null, readOnly = false) {
    const [items, setItems] = useState<BagItem[]>(() => (customerId ? [] : readStoredBag()));
    const [saved, setSaved] = useState<BagItem[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const waiting = useRef<UpdateBag[]>([]);
    const transfer = useRef<BagRequest | null | undefined>(undefined);
    const pending = useRef<{ request: BagRequest; items: BagItem[] } | null>(null);
    const sending = useRef(false);
    const mounted = useRef(false);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (!customerId && !readOnly) {
            saveGuestBag(items);
        }
    }, [customerId, items, readOnly]);

    useEffect(() => {
        if (!customerId || saved !== null) return;
        let active = true;
        if (transfer.current === undefined) transfer.current = guestImport();
        const request = transfer.current;

        fetchAccountBag(request)
            .then((response) => {
                if (!active) return;
                if (request) clearImported(request);
                const updates = waiting.current.splice(0);
                setItems(updates.reduce((lines, update) => update(lines), response));
                setSaved(response);
                setFailed(false);
            })
            .catch(() => {
                if (active) setFailed(true);
            });

        return () => {
            active = false;
        };
    }, [attempt, customerId, saved]);

    useEffect(() => {
        if (!customerId || saved === null || failed || sending.current) return;
        const changes = changesBetween(saved, items);
        if (!pending.current && !changes.length) return;

        const batch = pending.current ?? {
            request: { requestId: crypto.randomUUID(), changes },
            items,
        };
        pending.current = batch;
        sending.current = true;
        fetchAccountBag(batch.request)
            .then((response) => {
                sending.current = false;
                if (!mounted.current) return;
                pending.current = null;
                setSaved(response);
                setItems((current) => applyChanges(response, changesBetween(batch.items, current)));
            })
            .catch(() => {
                sending.current = false;
                if (mounted.current) setFailed(true);
            });
    }, [attempt, customerId, failed, items, saved]);

    const retry = useCallback(() => {
        setFailed(false);
        setAttempt((value) => value + 1);
    }, []);

    useEffect(() => {
        if (!customerId) return;
        window.addEventListener('online', retry);
        return () => window.removeEventListener('online', retry);
    }, [customerId, retry]);

    const setBag = useCallback(
        (update: UpdateBag) => {
            if (customerId && saved === null) waiting.current.push(update);
            else setItems(update);
        },
        [customerId, saved],
    );

    return {
        items,
        setBag,
        loading: Boolean(customerId && saved === null && !failed),
        failed,
        retry,
    };
}
