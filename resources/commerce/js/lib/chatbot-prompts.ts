import type { ShoppingProduct } from '@/data/catalogue';
import { formatMoney, STORE_CURRENCY } from './money';

export type ChatbotPrompt = {
    kind: 'scent' | 'gift' | 'budget' | 'delivery';
    label: string;
    detail: string;
    message: string;
};

export function chatbotPrompts(products: ShoppingProduct[], currency: string | null = STORE_CURRENCY): ChatbotPrompt[] {
    let lowest = Infinity;

    for (const product of products) {
        for (const variant of product.variants) {
            if (Number.isFinite(variant.price) && variant.price >= 0) {
                lowest = Math.min(lowest, variant.price);
            }
        }
    }

    if (!Number.isFinite(lowest)) {
        return [
            {
                kind: 'delivery',
                label: 'Delivery and returns',
                detail: 'Shipping and store policies',
                message: 'Where can I find your delivery and return policies?',
            },
        ];
    }

    const budget = Math.max(5, Math.ceil(lowest / 5) * 5);
    return [
        {
            kind: 'scent',
            label: 'Find sweets and snacks',
            detail: 'Browse by flavour or pack size',
            message: 'Help me find sweets and snacks based on the flavours I like.',
        },
        {
            kind: 'gift',
            label: 'Choose a gift',
            detail: 'Match a person or occasion',
            message: 'Help me choose a sweets assortment as a gift.',
        },
        {
            kind: 'budget',
            label: `${formatMoney(budget, 0, currency)} or less`,
            detail: 'Explore options within a budget',
            message: `Can you suggest products that cost ${budget} ${currency ?? STORE_CURRENCY} or less?`,
        },
    ];
}

export function chatbotSupportLink(configured: string | undefined) {
    if (!configured?.trim()) return null;

    try {
        const url = new URL(configured.trim());
        if (url.protocol === 'https:' && !url.username && !url.password)
            return url.href;
        if (
            url.protocol === 'mailto:' &&
            /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(decodeURIComponent(url.pathname))
        )
            return url.href;
    } catch {
        return null;
    }

    return null;
}
