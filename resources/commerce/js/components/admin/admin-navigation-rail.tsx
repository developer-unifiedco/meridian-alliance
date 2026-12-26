import { Button } from '@ui-sdk/react/button';
import {
    ScrollArea,
    ScrollAreaContent,
    ScrollAreaViewport,
} from '@ui-sdk/react/scroll-area';
import { ChevronsDown, ChevronsUp } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useAdminRailIndicator } from '@/hooks/use-admin-motion';
import type { AdminTheme } from '@/hooks/use-admin-theme';

type Edge = 'top' | 'bottom';
type Cue = '' | 'more' | 'notification';

const itemsId = 'admin-navigation-items';
const cueInset = 44;

function revealItem(viewport: HTMLElement, item: HTMLElement) {
    const bounds = viewport.getBoundingClientRect();
    const target = item.getBoundingClientRect();
    const inset = Math.min(cueInset + 4, viewport.clientHeight / 3);
    const top = bounds.top + (viewport.scrollTop > 1 ? inset : 0);
    const remaining =
        viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
    const bottom = bounds.bottom - (remaining > 1 ? inset : 0);

    if (target.top < top) viewport.scrollTop += target.top - top;
    else if (target.bottom > bottom) viewport.scrollTop += target.bottom - bottom;
}

function getCue(hasMore: boolean, hasNotification: boolean): Cue {
    if (!hasMore) return '';
    return hasNotification ? 'notification' : 'more';
}

function ScrollCue({
    edge,
    cue,
    onPress,
}: {
    edge: Edge;
    cue: Cue;
    onPress: (keyboard: boolean) => void;
}) {
    if (!cue) return null;

    const Icon = edge === 'top' ? ChevronsUp : ChevronsDown;
    const label =
        edge === 'top' ? 'Show earlier menu items' : 'Show more menu items';

    return (
        <div className="admin-rail-edge" data-edge={edge}>
            <Button
                type="button"
                className="admin-rail-scroll-button"
                aria-label={label}
                aria-controls={itemsId}
                aria-description={
                    cue === 'notification'
                        ? 'Hidden menu items have notifications'
                        : undefined
                }
                onClick={(event) => onPress(event.detail === 0)}
            >
                <Icon aria-hidden="true" size={19} />
                {cue === 'notification' && (
                    <span className="admin-rail-scroll-dot" aria-hidden="true" />
                )}
            </Button>
        </div>
    );
}

export function AdminNavigationRail({
    children,
    pathname,
    theme,
}: {
    children: ReactNode;
    pathname: string;
    theme: AdminTheme;
}) {
    const viewportRef = useRef<HTMLDivElement>(null);
    const linksRef = useRef<HTMLDivElement>(null);
    const [cues, setCues] = useState<{ top: Cue; bottom: Cue }>({
        top: '',
        bottom: '',
    });
    useAdminRailIndicator(linksRef, pathname, theme);

    useLayoutEffect(() => {
        const viewport = viewportRef.current;
        const links = linksRef.current;
        if (!viewport || !links) return;

        let visible = false;
        const updateCues = () => {
            if (!viewport.clientHeight) return;

            const hasAbove = viewport.scrollTop > 1;
            const hasBelow =
                viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop >
                1;
            const bounds = viewport.getBoundingClientRect();
            const inset = Math.min(cueInset, viewport.clientHeight / 3);
            const visibleTop = bounds.top + (hasAbove ? inset : 0);
            const visibleBottom = bounds.bottom - (hasBelow ? inset : 0);
            const badges = [
                ...links.querySelectorAll('[data-slot="admin-count-badge"]'),
            ].map((badge) => {
                const rect = badge.getBoundingClientRect();
                return {
                    badge,
                    above: rect.top < visibleTop,
                    below: rect.bottom > visibleBottom,
                    notification: badge.parentElement?.hasAttribute(
                        'data-admin-notification',
                    ),
                };
            });
            const top = getCue(
                hasAbove,
                badges.some((item) => item.notification && item.above),
            );
            const bottom = getCue(
                hasBelow,
                badges.some((item) => item.notification && item.below),
            );
            for (const { badge, above, below } of badges) {
                badge.toggleAttribute('data-admin-badge-hidden', above || below);
            }

            const focusedEdge =
                document.activeElement?.closest<HTMLElement>('.admin-rail-edge');
            if (
                focusedEdge?.parentElement === viewport.parentElement &&
                ((focusedEdge.dataset.edge === 'top' && !top) ||
                    (focusedEdge.dataset.edge === 'bottom' && !bottom))
            ) {
                const firstVisible = [
                    ...links.querySelectorAll<HTMLElement>('a[href], button'),
                ].find((item) => {
                    const rect = item.getBoundingClientRect();
                    return rect.top >= visibleTop && rect.bottom <= visibleBottom;
                });
                firstVisible?.focus({ preventScroll: true });
            }

            setCues((current) =>
                current.top === top && current.bottom === bottom
                    ? current
                    : { top, bottom },
            );
        };

        const measure = () => {
            if (!visible && viewport.clientHeight) {
                const active = links.querySelector<HTMLElement>(
                    '[data-admin-active="true"]',
                );
                if (active) revealItem(viewport, active);
            }
            visible = viewport.clientHeight > 0;
            updateCues();
        };

        const resize = new ResizeObserver(measure);
        const changes = new MutationObserver(updateCues);
        measure();
        viewport.addEventListener('scroll', updateCues, { passive: true });
        resize.observe(viewport);
        resize.observe(links);
        changes.observe(links, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-admin-notification'],
        });
        return () => {
            viewport.removeEventListener('scroll', updateCues);
            resize.disconnect();
            changes.disconnect();
        };
    }, [pathname]);

    function scrollPage(direction: number, keyboard: boolean) {
        const viewport = viewportRef.current;
        if (!viewport) return;

        viewport.scrollBy({
            top: direction * viewport.clientHeight * 0.85,
            behavior:
                keyboard || matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'instant'
                    : 'smooth',
        });
    }

    return (
        <aside
            aria-label="Admin navigation"
            className="admin-nav admin-sidebar-pill hidden h-full w-(--admin-sidebar-width) shrink-0 md:block"
        >
            <ScrollArea className="admin-rail">
                <ScrollCue
                    edge="top"
                    cue={cues.top}
                    onPress={(keyboard) => scrollPage(-1, keyboard)}
                />
                <ScrollAreaViewport
                    id={itemsId}
                    ref={viewportRef}
                    className="admin-rail-viewport"
                    onFocusCapture={(event) => {
                        if (
                            event.target !== event.currentTarget &&
                            event.target.matches(':focus-visible')
                        ) {
                            revealItem(event.currentTarget, event.target);
                        }
                    }}
                >
                    <ScrollAreaContent ref={linksRef} className="admin-rail-links">
                        <span className="admin-rail-indicator" aria-hidden="true" />
                        {children}
                    </ScrollAreaContent>
                </ScrollAreaViewport>
                <ScrollCue
                    edge="bottom"
                    cue={cues.bottom}
                    onPress={(keyboard) => scrollPage(1, keyboard)}
                />
            </ScrollArea>
        </aside>
    );
}
