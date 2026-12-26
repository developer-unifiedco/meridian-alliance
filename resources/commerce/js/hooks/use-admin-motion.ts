import { useLayoutEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { AdminTheme } from './use-admin-theme';

const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';
const prefersReducedMotion = () =>
    matchMedia('(prefers-reduced-motion: reduce)').matches;
export const hasReferenceTheme = (theme: AdminTheme) =>
    theme === 'glass' || theme === 'light' || theme === 'dark';

export function useAdminPageMotion(
    mainRef: RefObject<HTMLElement | null>,
    pathname: string,
    theme: AdminTheme,
) {
    const previousPath = useRef<string | null>(null);

    useLayoutEffect(() => {
        const main = mainRef.current;
        const initial = previousPath.current === null;
        const changed = previousPath.current !== pathname;
        if (
            !main ||
            !changed ||
            !hasReferenceTheme(theme) ||
            main.querySelector('[data-admin-page-motion="off"]') ||
            prefersReducedMotion()
        ) {
            previousPath.current = pathname;
            return;
        }

        const painted = requestAnimationFrame(() => {
            previousPath.current = pathname;
        });

        const glass = theme === 'glass';
        const base = initial ? 360 : 0;
        const board = {
            opacity: 0,
            transform: 'translateY(22px) scale(0.975)',
        };
        const copy = {
            opacity: 0,
            transform: 'translateY(12px)',
            filter: 'blur(6px)',
        };
        const word = {
            opacity: 0,
            transform: 'translateY(70%) rotate(2deg)',
            filter: 'blur(10px)',
        };
        const cardDelays = [40, 90, 140, 200, 260, 320];
        const cards = [
            ...main.querySelectorAll(
                '.admin-glass-card:not(.admin-glass-card .admin-glass-card)',
            ),
        ];
        const headings = [
            ...main.querySelectorAll('h2, .admin-dashboard-metrics > div'),
        ].slice(0, 16);
        const rows = [
            ...main.querySelectorAll('tbody tr, .admin-data-row'),
        ].slice(0, 10);
        const title = main.querySelector('h1');
        const animations = [
            ...cards.map((card, index) =>
                card.animate([board, { opacity: 1, transform: 'none' }], {
                    duration: glass ? 720 : 750,
                    delay: base + (cardDelays[index] ?? 380),
                    easing: ease,
                    fill: 'backwards',
                }),
            ),
            ...headings.map((heading, index) =>
                heading.animate(
                    [copy, { opacity: 1, transform: 'none', filter: 'none' }],
                    {
                        duration: glass ? 650 : 700,
                        delay:
                            base +
                            (glass ? 240 : 260) +
                            Math.min(index, 8) * (glass ? 70 : 75),
                        easing: ease,
                        fill: 'backwards',
                    },
                ),
            ),
            ...rows.map((row, index) =>
                row.animate(
                    [
                        {
                            opacity: 0,
                            transform: 'translateY(10px)',
                            clipPath: 'inset(0 0 100% 0)',
                        },
                        { opacity: 1, transform: 'none', clipPath: 'inset(0)' },
                    ],
                    {
                        duration: glass ? 550 : 600,
                        delay:
                            base +
                            (glass ? 300 : 520) +
                            index * (glass ? 45 : 70),
                        easing: ease,
                        fill: 'backwards',
                    },
                ),
            ),
        ];
        if (title) {
            animations.push(
                title.animate(
                    [word, { opacity: 1, transform: 'none', filter: 'none' }],
                    {
                        duration: 800,
                        delay: base,
                        easing: ease,
                        fill: 'backwards',
                    },
                ),
            );
        }

        return () => {
            cancelAnimationFrame(painted);
            animations.forEach((animation) => animation.cancel());
        };
    }, [mainRef, pathname, theme]);
}

export function useAdminRailIndicator(
    ref: RefObject<HTMLDivElement | null>,
    pathname: string,
    theme: AdminTheme,
) {
    useLayoutEffect(() => {
        const rail = ref.current;
        if (!rail || !hasReferenceTheme(theme)) return;
        const indicator = rail.querySelector<HTMLElement>(
            '.admin-rail-indicator',
        );
        const current = rail.querySelector<HTMLElement>(
            '[data-admin-active="true"]',
        );
        if (!indicator || !current) return;

        function position() {
            if (!indicator || !current || !rail) return;
            indicator.style.width = `${current.offsetWidth}px`;
            indicator.style.height = `${current.offsetHeight}px`;
            indicator.style.transform = `translate(${current.offsetLeft}px, ${current.offsetTop}px)`;
            rail.toggleAttribute('data-indicator', current.offsetWidth > 0);
        }

        position();
        const observer = new ResizeObserver(position);
        observer.observe(rail);
        observer.observe(current);
        return () => {
            observer.disconnect();
            rail.removeAttribute('data-indicator');
        };
    }, [ref, pathname, theme]);
}

type Point = [number, number];

function smoothPath(points: Point[]) {
    const length = points.length;
    const point = (index: number) => points[(index + length) % length];
    const format = (value: number) => value.toFixed(1);
    let path = `M ${format(points[0][0])} ${format(points[0][1])}`;

    for (let index = 0; index < length; index++) {
        const previous = point(index - 1);
        const start = point(index);
        const end = point(index + 1);
        const next = point(index + 2);
        const firstX = start[0] + (end[0] - previous[0]) / 6;
        const firstY = start[1] + (end[1] - previous[1]) / 6;
        const secondX = end[0] - (next[0] - start[0]) / 6;
        const secondY = end[1] - (next[1] - start[1]) / 6;
        path += ` C ${[firstX, firstY, secondX, secondY, ...end].map(format).join(' ')}`;
    }

    return `${path} Z`;
}

function liquidThemeFrames(x: number, y: number) {
    const { innerWidth: width, innerHeight: height } = window;
    const radius =
        Math.max(
            Math.hypot(x, y),
            Math.hypot(width - x, y),
            Math.hypot(x, height - y),
            Math.hypot(width - x, height - y),
        ) /
            0.76 +
        60;
    const vertices = 10;
    const phases = Array.from(
        { length: vertices },
        () => Math.random() * Math.PI * 2,
    );
    const rotation = Math.random() * Math.PI * 2;

    return Array.from({ length: 31 }, (_, frame) => {
        const progress = frame / 30;
        const eased =
            progress < 0.5
                ? 4 * progress ** 3
                : 1 - (-2 * progress + 2) ** 3 / 2;
        const distance = Math.max(2, radius * eased);
        const time = progress * Math.PI * 2.2;
        const points = phases.map((phase, index): Point => {
            const angle =
                (index / vertices) * Math.PI * 2 + rotation + progress * 0.9;
            const wave =
                1 +
                0.24 *
                    (0.55 * Math.sin(2 * angle + phase + time) +
                        0.3 *
                            Math.sin(
                                3 * angle -
                                    time * 1.4 +
                                    phases[(index + 3) % vertices],
                            ) +
                        0.15 * Math.sin(5 * angle + time * 0.7));
            return [
                x + Math.cos(angle) * distance * wave,
                y + Math.sin(angle) * distance * wave,
            ];
        });
        return { clipPath: `path("${smoothPath(points)}")` };
    });
}

let activeThemeTransition: ViewTransition | undefined;

export function transitionAdminTheme(update: () => void, x: number, y: number) {
    if (!document.startViewTransition || prefersReducedMotion()) {
        update();
        return;
    }

    activeThemeTransition?.skipTransition();
    const root = document.documentElement;
    root.classList.add('admin-theme-transition');
    const transition = document.startViewTransition(() => flushSync(update));
    activeThemeTransition = transition;

    void transition.ready
        .then(() => {
            root.animate(liquidThemeFrames(x, y), {
                duration: 1050,
                easing: 'linear',
                pseudoElement: '::view-transition-new(root)',
            });
        })
        .catch(() => {});

    const clear = () => {
        if (activeThemeTransition !== transition) return;
        activeThemeTransition = undefined;
        root.classList.remove('admin-theme-transition');
    };
    void transition.finished.then(clear, clear);
}
