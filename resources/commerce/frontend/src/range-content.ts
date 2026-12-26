import arabic from '../../data/storefront-arabic.json';
import { localText, type Translation } from '../../js/data/page-management';
import { rangePreset, type RangeLabel } from '../../js/data/range-showcase';
import type { StorefrontContent } from './storefront-translation';

const arabicDefaults: Record<string, string> = arabic;
const destinationPrefix = /^(?:\/(?!\/)|#[a-z0-9_-]|https:\/\/[^/?#])/i;

function destination(value: string | undefined, fallback = '') {
    if (!value || !destinationPrefix.test(value)) return fallback;
    for (const character of value) {
        const code = character.charCodeAt(0);
        if (code <= 32 || code === 127 || character === '\\') return fallback;
    }
    return value;
}

export function setRangeContent(content?: StorefrontContent, selectedSlide?: string) {
    const settings = content?.pages?.home?.sections.find(({ id }) => id === 'range')?.showcase;
    const language = content?.language ?? 'en';
    const translate = (source: string, override?: Translation) =>
        (override && localText(override.en ?? '', override.ar, language)) ||
        content?.sectionCopy?.range?.[source] ||
        content?.copy?.[source] ||
        (language === 'ar' ? arabicDefaults[source] : '') ||
        source;
    const labels = Object.fromEntries(
        (Object.keys(rangePreset.labels) as RangeLabel[]).map((key) => [
            key,
            translate(rangePreset.labels[key], settings?.labels?.[key]),
        ]),
    );
    const chapters = rangePreset.chapters.map((chapter) => {
        const override = settings?.chapters?.[chapter.id];
        const title = translate(chapter.title, override?.title);
        return {
            ...chapter,
            title,
            brush: override?.brush || chapter.brush,
            color: override?.color && /^#[0-9a-f]{6}$/i.test(override.color) ? override.color : chapter.color,
            navHref: destination(override?.navHref, '#range-' + chapter.id),
            slides: Object.fromEntries(
                chapter.slides.map((code) => {
                    const original = rangePreset.slides[code];
                    const slide = settings?.slides?.[code];
                    return [
                        code,
                        {
                            title: translate(original.title, slide?.title),
                            subtitle: translate(original.subtitle, slide?.subtitle),
                            action: slide?.action ? translate('', slide.action) || title : title,
                            href: destination(slide?.href),
                            alt: slide?.alt ? translate('', slide.alt) : '',
                            pack: slide?.pack || original.pack,
                            tile: slide?.tile || original.tile,
                            pieces: original.pieces.map(
                                (asset, index) => slide?.pieces?.[String(index + 1)] || asset,
                            ),
                        },
                    ];
                }),
            ),
        };
    });
    Object.assign(window, {
        meridianRangeShowcase: {
            chapters,
            labels,
            selectedSlide,
            browseHref: destination(settings?.browseHref, rangePreset.browseHref),
        },
    });
}
