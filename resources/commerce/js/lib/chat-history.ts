import type { ChatbotProductCard, ChatbotTurn } from '@/types/chatbot';

export const CHAT_HISTORY_KEY = 'meridian-chat-history-v1';
const MAX_TURNS = 4;

type ChatHistory = {
    scope: string;
    sessionUuid: string;
    turns: ChatbotTurn[];
};

type HistoryWindow = Pick<
    Window,
    'localStorage' | 'crypto' | 'addEventListener' | 'removeEventListener'
>;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isProductCard(value: unknown): value is ChatbotProductCard {
    return (
        isRecord(value) &&
        typeof value.product_id === 'number' &&
        Number.isSafeInteger(value.product_id) &&
        value.product_id > 0 &&
        typeof value.variant_id === 'number' &&
        Number.isSafeInteger(value.variant_id) &&
        value.variant_id > 0 &&
        typeof value.name === 'string' &&
        typeof value.variant_name === 'string' &&
        typeof value.price === 'string' &&
        typeof value.price_label === 'string' &&
        typeof value.currency === 'string' && /^[A-Z]{3}$/.test(value.currency) &&
        value.in_stock === true &&
        (value.available_options === undefined ||
            (Array.isArray(value.available_options) &&
                value.available_options.every(
                    (option) => typeof option === 'string',
                ))) &&
        typeof value.image === 'string' &&
        (value.image === '' ||
            /^(?:\/(?![\\/])|https?:\/\/)/i.test(value.image)) &&
        value.href ===
            `/discover/products/${value.product_id}?variant=${value.variant_id}`
    );
}

function isTurn(value: unknown): value is ChatbotTurn {
    return (
        isRecord(value) &&
        typeof value.message === 'string' &&
        typeof value.reply === 'string' &&
        Array.isArray(value.products) &&
        value.products.every(isProductCard)
    );
}

function readHistory(browser: HistoryWindow): ChatHistory | null | undefined {
    let raw: string | null;
    try {
        raw = browser.localStorage.getItem(CHAT_HISTORY_KEY);
    } catch {
        return undefined;
    }

    if (!raw) return null;

    try {
        const saved: unknown = JSON.parse(raw);
        if (
            !isRecord(saved) ||
            typeof saved.scope !== 'string' ||
            typeof saved.sessionUuid !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
                saved.sessionUuid,
            ) ||
            !Array.isArray(saved.turns)
        ) {
            return null;
        }

        return {
            scope: saved.scope,
            sessionUuid: saved.sessionUuid,
            turns: saved.turns
                .slice(-MAX_TURNS)
                
                .filter(isTurn),
        };
    } catch {
        return null;
    }
}

function createUuid(crypto: Crypto): string {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();

    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) =>
        byte.toString(16).padStart(2, '0'),
    ).join('');

    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createChatHistoryStore(
    scope: string,
    getBrowser = (): HistoryWindow => window,
) {
    let history: ChatHistory | null = null;
    let initialized = false;
    let persisted = false;
    const listeners = new Set<() => void>();

    function publish(next: ChatHistory | null) {
        history = next;
        listeners.forEach((listener) => listener());
    }

    function persist(browser: HistoryWindow, next: ChatHistory) {
        try {
            browser.localStorage.setItem(
                CHAT_HISTORY_KEY,
                JSON.stringify(next),
            );
            persisted = true;
        } catch {
            persisted = false;
        }
        publish(next);
    }

    function sync(event: StorageEvent) {
        if (event.key !== CHAT_HISTORY_KEY && event.key !== null) return;

        const saved = readHistory(getBrowser());
        if (saved === undefined) return;

        persisted = saved?.scope === scope;
        publish(persisted ? saved : null);
    }

    function subscribe(listener: () => void) {
        const browser = getBrowser();
        if (listeners.size === 0) {
            const saved = readHistory(browser);
            if (saved?.scope === scope) {
                history = saved;
                persisted = true;
            } else if (!initialized) {
                persist(browser, {
                    scope,
                    sessionUuid: createUuid(browser.crypto),
                    turns: [],
                });
            } else if (saved || (saved === null && persisted)) {
                history = null;
                persisted = false;
            }
            initialized = true;
            browser.addEventListener('storage', sync);
        }
        listeners.add(listener);

        return () => {
            listeners.delete(listener);
            if (listeners.size === 0)
                browser.removeEventListener('storage', sync);
        };
    }

    function appendTurn(sessionUuid: string, turn: ChatbotTurn) {
        if (listeners.size === 0 || history?.sessionUuid !== sessionUuid)
            return;

        const browser = getBrowser();
        const saved = readHistory(browser);
        if (
            (saved &&
                (saved.scope !== scope || saved.sessionUuid !== sessionUuid)) ||
            (saved === null && persisted)
        ) {
            persisted = saved?.scope === scope;
            publish(persisted ? saved : null);
            return;
        }

        const turns = persisted && saved ? saved.turns : history.turns;
        persist(browser, {
            scope,
            sessionUuid,
            turns: [...turns, turn].slice(-MAX_TURNS),
        });
    }

    return { subscribe, getSnapshot: () => history, appendTurn };
}
