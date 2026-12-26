import preset from '../../data/range-showcase.json';
import type { Translation } from './page-management';

type Slide = {
    title: string;
    subtitle: string;
    tile: string;
    pieces: string[];
    pack: string;
};

export const rangePreset = {
    ...preset,
    slides: preset.slides as Record<string, Slide>,
};

export type RangeLabel = keyof typeof preset.labels;
export type RangeChapter = {
    title?: Translation;
    color?: string;
    brush?: string;
    navHref?: string;
};
export type RangeSlide = {
    title?: Translation;
    subtitle?: Translation;
    action?: Translation;
    alt?: Translation;
    href?: string;
    pack?: string;
    tile?: string;
    pieces?: Record<string, string>;
};
export type RangeSettings = {
    chapters?: Record<string, RangeChapter>;
    slides?: Record<string, RangeSlide>;
    labels?: Partial<Record<RangeLabel, Translation>>;
    browseHref?: string;
};

export const initialRangeSlide = rangePreset.chapters[0].slides[0];

export function rangeChapterFor(code: string) {
    return rangePreset.chapters.find(({ slides }) => slides.includes(code)) ?? rangePreset.chapters[0];
}

export function rangeMedia(
    settings: RangeSettings,
    replace: (value: string) => string | undefined,
): RangeSettings {
    const resolve = (value?: string) => (value ? replace(value) : undefined);
    return {
        ...settings,
        chapters:
            settings.chapters &&
            Object.fromEntries(
                Object.entries(settings.chapters).map(([id, chapter]) => [
                    id,
                    { ...chapter, brush: resolve(chapter.brush) },
                ]),
            ),
        slides:
            settings.slides &&
            Object.fromEntries(
                Object.entries(settings.slides).map(([code, slide]) => [
                    code,
                    {
                        ...slide,
                        pack: resolve(slide.pack),
                        tile: resolve(slide.tile),
                        pieces:
                            slide.pieces &&
                            Object.fromEntries(
                                Object.entries(slide.pieces).map(([slot, image]) => [slot, resolve(image)]),
                            ),
                    },
                ]),
            ),
    } as RangeSettings;
}
