import { createContext, useContext, useEffect, useState } from 'react';
import type { RetailPack } from '../../js/data/catalogue';
import type { NavbarLink, PageSettings, ScopeCopy } from '../../js/data/page-management';
import type { WholesaleProduct } from './wholesale';
import type { MegaMenuTab } from '../../js/data/mega-menu';

export const storefrontLanguages = [
    { value: 'en', label: 'English' },
    { value: 'ar', label: 'العربية' },
] as const;

export type StorefrontLanguage = (typeof storefrontLanguages)[number]['value'];

const preferenceKey = 'meridian-storefront-language';
const languageCookie = 'meridian_storefront_language';

export function readStorefrontLanguage(): StorefrontLanguage {
    return typeof document !== 'undefined' &&
        document.cookie.split('; ').includes(languageCookie + '=ar')
        ? 'ar'
        : 'en';
}

export function savedStorefrontLanguage(): StorefrontLanguage | null {
    try {
        const language = window.localStorage.getItem(preferenceKey);
        return language === 'ar' || language === 'en' ? language : null;
    } catch {
        return null;
    }
}

export function writeStorefrontLanguage(language: StorefrontLanguage) {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie =
        languageCookie +
        '=' +
        language +
        '; Path=/; Max-Age=31536000; SameSite=Lax' +
        secure;
    try {
        window.localStorage.setItem(preferenceKey, language);
    } catch {
        // The first-party preference cookie is sufficient.
    }
}

type CatalogueCopy = RetailPack & {
    active: boolean;
    isDefault?: boolean;
    id: number;
    brandId: number;
    categoryId: number;
    name: string | null;
    variant: string | null;
    brand: string | null;
    brandDescription: string | null;
    brandKey: string | null;
    category: string | null;
    description: string | null;
    useCases: string | null;
    foodInformation: Record<string, string>;
    image: string | null;
    pack: string;
    weight: string;
};

export type StorefrontContent = {
    language: StorefrontLanguage;
    copy: Record<string, string>;
    megaMenu: MegaMenuTab[];
    catalogueMenu?: MegaMenuTab[];
    defaultNavigationLinks?: NavbarLink[];
    pages?: PageSettings;
    sectionCopy?: ScopeCopy;
    wholesaleGroups?: { id: string; products: WholesaleProduct[] }[];
    catalogue?: Record<string, CatalogueCopy>;
    collections?: {
        id: string;
        title: string;
        description?: string | null;
        productIds: number[];
        brandIds: number[];
    }[];
};

let current: StorefrontContent | undefined;
let pending: Promise<StorefrontContent> | undefined;
export const StorefrontPreviewContent = createContext<StorefrontContent | null>(
    null,
);

export function loadStorefrontContent(catalogue = false) {
    if (!pending || (catalogue && current && !current.catalogue)) {
        pending = fetch(
            '/storefront/content' + (catalogue ? '?catalogue=1' : ''),
            {
                headers: { Accept: 'application/json' },
                signal: AbortSignal.timeout(5000),
            },
        )
            .then(async (response) => {
                if (!response.ok)
                    throw new Error('Storefront content could not be loaded');
                current = (await response.json()) as StorefrontContent;
                return current;
            })
            .catch((error) => {
                pending = undefined;
                throw error;
            });
    }
    return pending;
}

export function useStorefrontContent() {
    const preview = useContext(StorefrontPreviewContent);
    const isPreview = preview !== null;
    const [content, setContent] = useState(current);
    useEffect(() => {
        if (isPreview) return;
        let active = true;
        void loadStorefrontContent()
            .then((page) => {
                if (active) setContent(page);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [isPreview]);
    return preview ?? content;
}

const translationRoot = '[data-storefront-translate]';
const excluded =
    'textarea, script, style, noscript, svg, code, pre, [contenteditable], [translate="no"], [data-translation-private]';
const attributes = ['aria-label', 'alt', 'title', 'placeholder'] as const;
type Copy = Text | Attr;

function owner(copy: Copy) {
    return copy instanceof Attr ? copy.ownerElement : copy.parentElement;
}

function copyTargets() {
    const targets = new Set<Copy>();
    const title = document.querySelector('title')?.firstChild;
    if (title instanceof Text) targets.add(title);
    for (const meta of document.querySelectorAll(
        'meta[name="description"], meta[property="og:title"], meta[property="og:description"]',
    )) {
        const content = meta.getAttributeNode('content');
        if (content) targets.add(content);
    }
    for (const root of document.querySelectorAll(translationRoot)) {
        if (root.closest(excluded)) continue;
        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
            {
                acceptNode: (node) =>
                    node instanceof Element && node.matches(excluded)
                        ? NodeFilter.FILTER_REJECT
                        : NodeFilter.FILTER_ACCEPT,
            },
        );

        for (let node: Node | null = root; node; node = walker.nextNode()) {
            if (node instanceof Text) targets.add(node);
            if (!(node instanceof Element)) continue;
            for (const name of attributes) {
                const attribute = node.getAttributeNode(name);
                if (attribute) targets.add(attribute);
            }
        }
    }
    return targets;
}

function escapePattern(text: string) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function copyTranslator(dictionary: Record<string, string>) {
    const exact = new Map(Object.entries(dictionary));
    const patterns = Object.entries(dictionary)
        .filter(([source]) => /\{\d+\}/.test(source))
        .map(([source, replacement]) => {
            const parts = source.split(/\{(\d+)\}/);
            const fields = parts.filter((_, index) => index % 2 === 1);
            const expression = parts
                .map((part, index) =>
                    index % 2 ? '(.+?)' : escapePattern(part),
                )
                .join('');
            return {
                pattern: new RegExp('^' + expression + '$', 'u'),
                fields,
                replacement,
            };
        });
    return (text: string) => {
        const direct = exact.get(text);
        if (direct !== undefined) return direct;
        if (text.length > 2500) return undefined;

        for (const { pattern, fields, replacement } of patterns) {
            const matched = pattern.exec(text);
            if (!matched) continue;
            return replacement.replace(/\{(\d+)\}/g, (token, id: string) => {
                const index = fields.indexOf(id);
                return index === -1 ? token : (matched[index + 1] ?? token);
            });
        }
    };
}

export function bindStorefrontCopy(
    dictionary: Record<string, string>,
    scopes: ScopeCopy = {},
) {
    const translation = copyTranslator(dictionary);
    const scopedTranslation = new Map(
        Object.entries(scopes).map(([scope, text]) => [
            scope,
            copyTranslator(text),
        ]),
    );
    const applied = new Map<Copy, { original: string; display: string }>();
    let frame = 0;

    function update() {
        for (const [copy] of applied) {
            if (!owner(copy)?.isConnected) applied.delete(copy);
        }
        for (const copy of copyTargets()) {
            const source = copy.nodeValue ?? '';
            if (applied.get(copy)?.display === source) continue;
            const trimmed = source.trim();
            if (!trimmed) continue;
            const key = trimmed.replace(/\s+/g, ' ');
            const scope = owner(copy)?.closest<HTMLElement>(
                '[data-page-section]',
            )?.dataset.pageSection;
            const replacement =
                (scope ? scopedTranslation.get(scope)?.(key) : undefined) ??
                translation(key);
            if (replacement === undefined || replacement === trimmed) continue;
            const display = source.replace(trimmed, () => replacement);
            applied.set(copy, { original: source, display });
            copy.nodeValue = display;
        }
    }

    update();
    const observer = new MutationObserver(() => {
        window.cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(update);
    });
    observer.observe(document.body, {
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: [...attributes],
        subtree: true,
    });
    observer.observe(document.head, {
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['content'],
        subtree: true,
    });

    return () => {
        observer.disconnect();
        window.cancelAnimationFrame(frame);
        for (const [copy, { original, display }] of applied) {
            if (copy.nodeValue === display) copy.nodeValue = original;
        }
    };
}
