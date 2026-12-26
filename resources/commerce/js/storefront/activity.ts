import { readStoredBag } from './bag-storage';
import type { BagItem } from '../data/catalogue';
import { products } from '../../frontend/src/catalogue';

const choiceKey = 'meridian.analytics-choice';
const visitorKey = 'meridian.analytics-visitor';
const preferenceEvent = 'meridian:cookie-preferences';
const changeEvent = 'meridian:analytics-choice';
export type AnalyticsChoice = 'allow' | 'decline';
const tokens = (value: string) =>
    value.toLocaleLowerCase('en').match(/\p{L}{2,32}/gu) ?? [];
const catalogueWords = new Set(
    products.flatMap(({ name, brand, category }) =>
        tokens(`${name} ${brand} ${category}`),
    ),
);
let lastSearch = { query: '', at: 0 };
let refusedInThisPage = false;

function read(key: string) {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function analyticsChoice(): AnalyticsChoice | null {
    const value = read(choiceKey);
    return value === 'allow' || value === 'decline' ? value : null;
}

export function csrfHeaders(): Record<string, string> {
    const token = document.cookie
        .split('; ')
        .find((item) => item.startsWith('XSRF-TOKEN='))
        ?.slice(11);
    if (token) return { 'X-XSRF-TOKEN': decodeURIComponent(token) };
    return {
        'X-CSRF-TOKEN':
            document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
                ?.content ?? '',
    };
}

function send(visitor: string, data: object) {
    void fetch('/storefront/activity', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...csrfHeaders(),
        },
        body: JSON.stringify({ visitor, ...data }),
        keepalive: true,
    }).catch(() => {});
}

export function activityVisitor() {
    if (
        typeof window === 'undefined' ||
        refusedInThisPage ||
        analyticsChoice() !== 'allow'
    )
        return null;
    const existing = read(visitorKey);
    if (existing) return existing;

    try {
        const visitor = crypto.randomUUID();
        window.localStorage.setItem(visitorKey, visitor);
        return visitor;
    } catch {
        return null;
    }
}

export function saveAnalyticsChoice(choice: AnalyticsChoice) {
    const existing = read(visitorKey);
    if (choice === 'decline') refusedInThisPage = true;
    try {
        window.localStorage.setItem(choiceKey, choice);
        if (choice === 'decline') window.localStorage.removeItem(visitorKey);
    } catch {
        if (choice === 'decline' && existing)
            send(existing, { event: 'withdraw' });
        return false;
    }

    refusedInThisPage = choice === 'decline';
    if (choice === 'decline' && existing) send(existing, { event: 'withdraw' });
    window.dispatchEvent(new CustomEvent(changeEvent));
    return true;
}

export function openCookiePreferences() {
    window.dispatchEvent(new CustomEvent(preferenceEvent));
}

export function watchPrivacy(open: () => void, changed: () => void) {
    window.addEventListener(preferenceEvent, open);
    window.addEventListener(changeEvent, changed);
    window.addEventListener('storage', changed);
    return () => {
        window.removeEventListener(preferenceEvent, open);
        window.removeEventListener(changeEvent, changed);
        window.removeEventListener('storage', changed);
    };
}

export function trackActivity(
    data:
        | { event: 'visit' }
        | { event: 'view'; product: string }
        | { event: 'search'; query: string },
) {
    if (
        typeof window !== 'undefined' &&
        window.location.pathname.startsWith('/admin/page-preview/')
    )
        return;
    const visitor = activityVisitor();
    if (!visitor) return;
    if (data.event !== 'search') {
        send(visitor, data);
        return;
    }

    const query = [
        ...new Set(
            tokens(data.query).filter((word) => catalogueWords.has(word)),
        ),
    ]
        .join(' ')
        .slice(0, 120);
    const at = Date.now();
    if (lastSearch.query === query && at - lastSearch.at < 1500) return;
    lastSearch = { query, at };
    send(visitor, { event: 'search', query });
}

export function trackCart(bag: BagItem[] = readStoredBag()) {
    const visitor = activityVisitor();
    if (visitor)
        send(visitor, {
            event: 'cart',
            items: bag.map(({ id, variantId, quantity }) => ({
                product: Number(id.slice('catalogue:'.length)),
                variant: variantId,
                quantity,
            })),
        });
}
