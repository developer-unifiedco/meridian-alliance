import { flushSync } from 'react-dom';
import type { Root } from 'react-dom/client';
import {
    defaultPages,
    previewOrigin,
    type PageKey,
    type PreviewDraft,
} from '../../js/data/page-management';
import { MeridianHomepage } from './MeridianHomepage';
import { loadStorefrontSession } from './components/ShoppingCountrySwitch';
import { applyCatalogueContent, catalogue } from './catalogue';
import { applyCatalogueFilters } from './shopCatalogue';
import { StorefrontPreviewContent, type StorefrontContent } from './storefront-translation';
import { initializeStorefront } from './storefront-interactions.js';
import { rangeChapterFor } from '../../js/data/range-showcase';
import { setRangeContent } from './range-content';

type MotionWindow = Window & { meridianRenderPageMotion?: () => void };

export function loadPageMotion() {
    const motion = document.createElement('script');
    Object.assign(window, { catalogue });
    motion.src = '/meridian-assets/motion.js?v=managed-range';
    document.body.append(motion);
    return new Promise<void>((resolve) => {
        motion.addEventListener('load', () => resolve(), { once: true });
        motion.addEventListener('error', () => resolve(), { once: true });
    });
}

export function startPagePreview(page: PageKey, root: Root) {
    const snapshots = new Map<string, Promise<StorefrontContent>>();
    const sessionRequest = loadStorefrontSession().catch(() => null);
    let sequence = 0;
    let cleanup: (() => void) | undefined;
    let motion: Promise<void> | undefined;
    let lastFocus: string | undefined;
    let lastRangeSlide: string | undefined;
    let lastMobile: boolean | undefined;
    let catalogueLanguage: string | undefined;
    let structure = '';

    function published(language: string) {
        let response = snapshots.get(language);
        if (!response) {
            response = fetch(
                '/admin/page-preview-data?catalogue=1&wholesale=' +
                    (page === 'home' ? '1' : '0') +
                    '&lang=' +
                    language,
                {
                    headers: { Accept: 'application/json' },
                    signal: AbortSignal.timeout(8000),
                },
            )
                .then((result) => {
                    if (!result.ok) throw new Error('Could not load the storefront preview');
                    return result.json() as Promise<StorefrontContent>;
                })
                .catch((error) => {
                    snapshots.delete(language);
                    throw error;
                });
            snapshots.set(language, response);
        }
        return response;
    }

    function focusSection(message: PreviewDraft) {
        document
            .querySelectorAll('[data-preview-tab]')
            .forEach((link) => link.removeAttribute('data-preview-tab'));
        if (page === 'navigation') {
            const mobile = document.querySelector<HTMLDialogElement>('#mobile-panel');
            if (message.mobile) {
                if (mobile && !mobile.open)
                    document.querySelector<HTMLButtonElement>('.mobile-menu-toggle')?.click();
                const detail = Array.from(
                    document.querySelectorAll<HTMLDetailsElement>('[data-mobile-menu]'),
                ).find((item) => item.dataset.mobileMenu === message.focus);
                if (detail) detail.open = true;
            } else {
                if (mobile?.open) mobile.close();
                const toggle = Array.from(
                    document.querySelectorAll<HTMLButtonElement>('.main-nav .nav-toggle'),
                ).find((button) => button.getAttribute('aria-controls') === message.focus);
                const link = Array.from(
                    document.querySelectorAll<HTMLElement>('.main-nav [data-managed-tab]'),
                ).find((item) => item.dataset.managedTab === message.focus);
                link?.setAttribute('data-preview-tab', '');
                toggle?.parentElement?.setAttribute('data-preview-tab', '');
                if (toggle?.getAttribute('aria-expanded') !== 'true') toggle?.click();
            }
        } else if (message.focus) {
            const rangeAnchor = message.focus === 'range' && message.rangeSlide
                ? document.getElementById('range-' + rangeChapterFor(message.rangeSlide).id)
                : null;
            const section = rangeAnchor ?? Array.from(
                document.querySelectorAll<HTMLElement>('[data-page-section]'),
            ).find((element) => element.dataset.pageSection === message.focus);
            if (section) {
                const offset =
                    (document.querySelector('.site-header')?.getBoundingClientRect().height ?? 0) +
                    (rangeAnchor ? 0 : 18);
                window.scrollTo({
                    top: section.getBoundingClientRect().top + window.scrollY - offset,
                    behavior: 'instant',
                });
            }
        } else if (lastFocus) {
            window.scrollTo(0, 0);
        }
        lastFocus = message.focus;
        lastRangeSlide = message.rangeSlide;
        lastMobile = message.mobile;
    }

    // The frame is for reviewing storefront controls. Keep links and forms inside the editor.
    document.addEventListener(
        'click',
        (event) => {
            if (!(event.target instanceof Element)) return;
            if (event.target.closest('a')) event.preventDefault();
            if (
                event.target.closest(
                    '.wishlist-toggle, .country-switch, .storefront-language, [data-add], [data-add-detail], [data-open="quote"]',
                )
            ) {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        },
        true,
    );
    document.addEventListener('submit', (event) => event.preventDefault(), true);

    window.addEventListener('message', async (event: MessageEvent<PreviewDraft>) => {
        if (
            event.origin !== location.origin ||
            event.source !== window.parent ||
            event.data?.type !== previewOrigin ||
            event.data.page !== page
        )
            return;
        const message = event.data;
        const revision = ++sequence;
        try {
            const [content, session] = await Promise.all([
                published(message.language),
                sessionRequest,
            ]);
            if (revision !== sequence) return;
            const pages = {
                ...defaultPages,
                ...content.pages,
                ...(message.settings ? { [page]: message.settings } : {}),
            };
            if (catalogueLanguage !== message.language) {
                applyCatalogueContent(content.catalogue);
                applyCatalogueFilters(content.collections);
                catalogueLanguage = message.language;
            }
            const draft = {
                ...content,
                pages,
                sectionCopy: {
                    ...content.sectionCopy,
                    ...message.sectionCopy,
                },
                megaMenu: message.useCatalogueMenu
                    ? content.catalogueMenu ?? content.megaMenu
                    : message.megaMenu ?? content.megaMenu,
            };

            if (lastFocus !== message.focus || lastMobile !== message.mobile) {
                document.querySelector<HTMLDialogElement>('#mobile-panel[open]')?.close();
            }
            const nextStructure = JSON.stringify([
                pages.home.sections.map(({ id, visible, productIds }) => [id, visible, productIds]),
                draft.megaMenu.map(({ id, columns }) => [id, columns.length]),
            ]);
            const structuralChange = nextStructure !== structure;
            if (structuralChange) {
                cleanup?.();
                document
                    .querySelectorAll<HTMLElement>('.mega-panel[data-open]')
                    .forEach((panel) => {
                        panel.inert = true;
                        panel.removeAttribute('data-open');
                        panel.previousElementSibling?.setAttribute('aria-expanded', 'false');
                    });
            }
            flushSync(() =>
                root.render(
                    <StorefrontPreviewContent.Provider value={draft}>
                        <MeridianHomepage
                            session={session}
                            preview={page}
                            shopPage={page === 'shop'}
                        />
                    </StorefrontPreviewContent.Provider>,
                ),
            );
            if (structuralChange) {
                cleanup = initializeStorefront(catalogue);
                structure = nextStructure;
            }
            if (page === 'home') {
                setRangeContent(draft, message.rangeSlide);
                motion ??= loadPageMotion();
                await motion;
                (window as MotionWindow).meridianRenderPageMotion?.();
            }
            if (revision !== sequence) return;
            requestAnimationFrame(() => {
                if (revision !== sequence) return;
                if (page === 'navigation' || structuralChange || lastFocus !== message.focus ||
                    lastRangeSlide !== message.rangeSlide || lastMobile !== message.mobile)
                    focusSection(message);
                window.parent.postMessage(
                    { type: previewOrigin, state: 'rendered' },
                    location.origin,
                );
            });
        } catch {
            if (revision === sequence)
                window.parent.postMessage({ type: previewOrigin, state: 'error' }, location.origin);
        }
    });
    window.parent.postMessage({ type: previewOrigin, state: 'ready' }, location.origin);
}
