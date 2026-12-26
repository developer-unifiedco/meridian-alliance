import '../../css/page-navigation-progress.css';

import type { GlobalEvent } from '@inertiajs/core';
import {
    Progress,
    ProgressIndicator,
    ProgressLabel,
    ProgressTrack,
} from '@ui-sdk/react/progress';
import {
    type ReactNode,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import { flushSync } from 'react-dom';

type DocumentNavigationEvent = Event & {
    destination: { url: string; sameDocument: boolean };
    downloadRequest: string | null;
    signal: AbortSignal;
};

function isPageLink(event: MouseEvent) {
    if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        !(event.target instanceof Element)
    ) {
        return false;
    }

    const link = event.target.closest('a[href]');
    if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download')) {
        return false;
    }

    const target =
        link.getAttribute('target') ??
        document.querySelector('base[target]')?.getAttribute('target');
    return (
        (!target || target.toLowerCase() === '_self') &&
        link.origin === window.location.origin &&
        !(
            link.pathname === window.location.pathname &&
            link.search === window.location.search &&
            link.href.includes('#')
        )
    );
}

export function PageNavigationProgress({
    initializing = false,
    intro,
}: {
    initializing?: boolean;
    intro?: ReactNode;
}) {
    const overlay = useRef<HTMLDialogElement>(null);
    const labelId = useId();
    const [showIntro, setShowIntro] = useState(Boolean(intro));
    const [navigating, setNavigating] = useState(false);
    const [label, setLabel] = useState('Loading…');
    const busy = initializing || showIntro || navigating;

    useLayoutEffect(() => {
        if (busy) {
            setLabel(
                document.documentElement.lang === 'ar' ? 'جارٍ التحميل…' : 'Loading…',
            );
            overlay.current?.showModal();
        } else {
            overlay.current?.close();
        }
    }, [busy]);

    useEffect(() => {
        if (!showIntro) return;
        const timeout = window.setTimeout(() => setShowIntro(false), 650);
        return () => window.clearTimeout(timeout);
    }, [showIntro]);

    useEffect(() => {
        const listeners = new AbortController();
        const options = { signal: listeners.signal };
        const visits = new Set<object>();
        let documentVisit: Event | undefined;
        let recoveryTimer: number | undefined;

        function finishDocument(visit = documentVisit) {
            if (visit !== documentVisit) return;
            window.clearTimeout(recoveryTimer);
            documentVisit = undefined;
            setNavigating(visits.size > 0);
        }

        function startDocument(visit: Event) {
            window.clearTimeout(recoveryTimer);
            documentVisit = visit;
            setNavigating(true);
            // Downloads and browser-canceled loads can leave the current document open.
            recoveryTimer = window.setTimeout(() => finishDocument(visit), 30_000);
        }

        document.addEventListener(
            'inertia:start',
            (event) => {
                const { visit } = (event as GlobalEvent<'start'>).detail;
                if (
                    visit.method !== 'get' ||
                    !visit.showProgress ||
                    visit.prefetch ||
                    visit.preserveUrl ||
                    (visit.url.pathname === window.location.pathname &&
                        visit.url.search === window.location.search &&
                        visit.url.hash)
                )
                    return;

                visits.add(visit);
                setNavigating(true);
            },
            options,
        );

        document.addEventListener(
            'inertia:finish',
            (event) => {
                const { visit } = (event as GlobalEvent<'finish'>).detail;
                if (visits.delete(visit) && !documentVisit && visits.size === 0) {
                    flushSync(() => setNavigating(false));
                }
            },
            options,
        );

        const navigation = (window as Window & { navigation?: EventTarget }).navigation;
        if (navigation) {
            navigation.addEventListener(
                'navigate',
                (event) => {
                    const visit = event as DocumentNavigationEvent;
                    if (
                        visit.defaultPrevented ||
                        visit.signal.aborted ||
                        visit.destination.sameDocument ||
                        visit.downloadRequest != null ||
                        new URL(visit.destination.url).origin !== window.location.origin
                    )
                        return;

                    startDocument(visit);
                    visit.signal.addEventListener(
                        'abort',
                        () => finishDocument(visit),
                        {
                            ...options,
                            once: true,
                        },
                    );
                },
                options,
            );
        } else {
            window.addEventListener(
                'click',
                (event) => {
                    if (isPageLink(event)) startDocument(event);
                },
                options,
            );
        }

        window.addEventListener(
            'keydown',
            (event) => {
                if (!overlay.current?.open) return;
                if (event.key === 'Escape' && documentVisit) {
                    event.preventDefault();
                    window.stop();
                    finishDocument();
                }
                event.stopImmediatePropagation();
            },
            { ...options, capture: true },
        );

        window.addEventListener(
            'pagehide',
            () => {
                visits.clear();
                finishDocument();
                overlay.current?.close();
            },
            options,
        );

        return () => {
            window.clearTimeout(recoveryTimer);
            listeners.abort();
        };
    }, []);

    return (
        <dialog
            ref={overlay}
            className="page-navigation-layer"
            aria-labelledby={labelId}
            closedby="none"
            data-intro={showIntro || undefined}
            onCancel={(event) => event.preventDefault()}
            onAnimationEnd={(event) => {
                if (showIntro && event.target === event.currentTarget) {
                    setShowIntro(false);
                }
            }}
        >
            {showIntro && (
                <div aria-hidden="true" className="page-navigation-wordmark">
                    {intro}
                </div>
            )}
            <Progress
                className="page-navigation-progress"
                data-intro-label={showIntro || undefined}
                value={null}
            >
                <ProgressTrack aria-hidden="true">
                    <ProgressIndicator className="page-navigation-spinner" />
                </ProgressTrack>
                <ProgressLabel className="page-navigation-label" id={labelId}>
                    {label}
                </ProgressLabel>
            </Progress>
        </dialog>
    );
}
