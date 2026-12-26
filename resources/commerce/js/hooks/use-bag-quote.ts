import { useCallback, useEffect, useState } from 'react';
import type { BagItem } from '@/data/catalogue';

export type QuotedBagLine = {
    productId: number;
    requestedVariantId: number | null;
    variantId: number;
    productName: string;
    variantName: string;
    image: string;
    href: string;
    unitAmount: number;
    regularAmount: number | null;
    availableQuantity: number;
};

export type BagQuote = {
    countryCode: string | null;
    currency: string | null;
    canCheckout: boolean;
    lines: (QuotedBagLine | null)[];
};

export function useBagQuote(
    items: BagItem[],
    countryCode: string | null | undefined,
    changingCountry: boolean,
    onCountryMismatch?: () => void,
) {
    const body = JSON.stringify({
        items: items.map(({ id, variantId }) => ({
            productId: Number(id.slice('catalogue:'.length)),
            variantId: variantId ?? null,
        })),
    });
    const hasItems = items.length > 0;
    const [attempt, setAttempt] = useState(0);
    const refresh = useCallback(() => setAttempt((value) => value + 1), []);
    const key = JSON.stringify([countryCode, body, attempt]);
    const [result, setResult] = useState<{
        key: string;
        quote: BagQuote | null;
    }>();

    useEffect(() => {
        if (!countryCode || changingCountry || !hasItems) return;

        const controller = new AbortController();
        const xsrfCookie = document.cookie
            .split('; ')
            .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
            ?.slice('XSRF-TOKEN='.length);
        const csrf: Record<string, string> = xsrfCookie
            ? { 'X-XSRF-TOKEN': decodeURIComponent(xsrfCookie) }
            : {
                  'X-CSRF-TOKEN':
                      document.querySelector<HTMLMetaElement>(
                          'meta[name="csrf-token"]',
                      )?.content ?? '',
              };
        fetch('/storefront/bag/quote', {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                ...csrf,
            },
            body,
            signal: controller.signal,
        })
            .then(async (response) => {
                if (!response.ok) throw new Error('Could not check the bag');
                const quote: BagQuote = await response.json();
                if (controller.signal.aborted) return;
                if (quote.countryCode !== countryCode) {
                    onCountryMismatch?.();
                    setResult({ key, quote: null });
                    return;
                }
                setResult({ key, quote });
            })
            .catch(() => {
                if (!controller.signal.aborted) setResult({ key, quote: null });
            });

        return () => controller.abort();
    }, [body, changingCountry, countryCode, hasItems, key, onCountryMismatch]);

    const active = !changingCountry && result?.key === key ? result : undefined;

    return {
        quote: active?.quote ?? null,
        checking:
            hasItems && (changingCountry || (Boolean(countryCode) && !active)),
        failed: active?.quote === null,
        refresh,
    };
}
