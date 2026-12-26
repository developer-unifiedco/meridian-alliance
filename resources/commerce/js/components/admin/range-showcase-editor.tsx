import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import arabic from '../../../data/storefront-arabic.json';
import { BilingualTextPair } from '@/components/admin/bilingual-text-field';
import { ImageField } from '@/components/admin/house-homepage/fields';
import { DestinationField } from '@/components/admin/mega-menu-fields';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import type { HomeSection, PageSectionCopy, Translation } from '@/data/page-management';
import { rangeChapterFor, rangePreset, type RangeSettings, type RangeSlide } from '@/data/range-showcase';

const arabicDefaults: Record<string, string> = arabic;
const sharedFields = {
    browse: 'Browse link text',
    navigation: 'Chapter navigation label',
    pause: 'Pause motion label',
    resume: 'Resume motion label',
    previous: 'Previous slide label',
    next: 'Next slide label',
    products: 'Slide navigation label',
    action: 'Default product action label',
} as const;
const inputClass = 'admin-glass-input min-h-11 rounded-xl px-3 text-sm';
const artworkLabels: Record<string, string> = {
    dome: 'Jelly dome',
    flower: 'Flower jelly',
    jellies: 'Assorted jellies',
    berries: 'Berry jellies',
    apple: 'Apple wedge',
    raspberry: 'Mixed berries',
    orange: 'Orange wedge',
    slice: 'Citrus jelly slice',
    milk: 'Milk candy',
    toffee: 'Filled toffee',
    drops: 'Hard candies',
    fudge: 'Fudge cubes',
    bar: 'Peanut bar',
    peanut: 'Roasted peanuts',
    hazelnut: 'Hazelnuts',
    chocolate: 'Chocolate pieces',
    pair: 'Praline pair',
    truffle: 'Chocolate truffle',
    cocoa: 'Cocoa powder',
    'fruit-centre': 'Fruit-filled chocolate',
    caramel: 'Caramel swirl',
    cream: 'Milk splash',
    split: 'Broken milk candy',
    stack: 'Stacked milk candies',
    seeds: 'Sunflower seeds',
    rice: 'Puffed rice',
    nuts: 'Split peanut',
    wafer: 'Chocolate wafer',
    broken: 'Broken peanut bar',
    'hazel-bar': 'Hazelnut bar',
    'rice-bar': 'Puffed rice bar',
    'seed-bar': 'Sunflower seed bar',
    'hero-candy': 'Milk candy cutout',
    'hero-jelly': 'Jelly cutout',
    'hero-wafer': 'Wafer cutout',
    'loose-jelly': 'Loose jelly',
    'loose-praline': 'Loose praline',
};

function artworkLabel(name: string, pieces: string[], index: number) {
    const label = artworkLabels[name] ?? name.replaceAll('-', ' ');
    const occurrences = pieces.filter((piece) => piece === name).length;
    if (occurrences === 1) return label;
    const occurrence = pieces.slice(0, index + 1).filter((piece) => piece === name).length;
    return `${label} ${occurrence}`;
}

function setValue<T extends object, Key extends keyof T>(object: T, key: Key, value: T[Key] | undefined): T {
    const next = { ...object };
    if (value === undefined) delete next[key];
    else next[key] = value;
    return next;
}

function setItem<T extends object>(record: Record<string, T>, id: string, value: T) {
    return setValue(record, id, Object.keys(value).length ? value : undefined);
}

function RangeText({
    id,
    label,
    value,
    fallback,
    onChange,
}: {
    id: string;
    label: string;
    value?: Translation;
    fallback: Translation;
    onChange: (value?: Translation) => void;
}) {
    function update(locale: 'en' | 'ar', text: string) {
        const next = { ...(value ?? fallback), [locale]: text };
        onChange(next.en === fallback.en && next.ar === fallback.ar ? undefined : next);
    }
    return (
        <BilingualTextPair
            english={{
                name: id + '-en',
                label,
                value: value?.en ?? fallback.en,
                maxLength: 200,
                onChange: (text) => update('en', text),
            }}
            arabic={{
                name: id + '-ar',
                label,
                value: value?.ar ?? fallback.ar,
                maxLength: 200,
                onChange: (text) => update('ar', text),
            }}
        />
    );
}

function RangeDestination({
    label,
    value,
    placeholder,
    onChange,
}: {
    label: string;
    value?: string;
    placeholder: string;
    onChange: (href?: string) => void;
}) {
    return (
        <DestinationField
            label={label}
            value={value ?? ''}
            placeholder={placeholder}
            onChange={(href) => onChange(href || undefined)}
            onPick={({ href }) => onChange(href || undefined)}
        />
    );
}

function Sprite({ name }: { name: string }) {
    const index = rangePreset.sprites.indexOf(name);
    if (index < 0)
        return (
            <img
                src={'/meridian-assets/assets/motion/' + name + '.webp'}
                alt=""
                width={56}
                height={56}
                className="size-full object-contain"
            />
        );
    return (
        <span
            aria-hidden="true"
            className="size-full"
            style={{
                backgroundImage:
                    'url(/meridian-assets/assets/motion/range/' +
                    (index >= 16 ? 'centres' : 'sweets') +
                    '.webp)',
                backgroundSize: '400% 400%',
                backgroundPosition: `${((index % 4) * 100) / 3}% ${(Math.floor((index % 16) / 4) * 100) / 3}%`,
            }}
        />
    );
}

export function RangeShowcaseEditor({
    section,
    code,
    setCode,
    fields,
    change,
    upload,
    files,
}: {
    section: HomeSection;
    code: string;
    setCode: (code: string) => void;
    fields: PageSectionCopy[];
    change: (section: HomeSection) => void;
    upload: (file: File) => string | undefined;
    files: Record<string, File>;
}) {
    const [tab, setTab] = useState('text');
    const [notice, setNotice] = useState('');
    const chapter = rangeChapterFor(code);
    const preset = rangePreset.slides[code];
    const value = section.showcase ?? {};
    const slide = value.slides?.[code] ?? {};
    const chapterValue = value.chapters?.[chapter.id] ?? {};
    const chapterTitle = chapterValue.title?.en || chapter.title;

    function defaults(source: string): Translation {
        const entry = fields.find((field) => field.source === source && field.sections.range);
        const override = entry && section.copy[entry.key];
        return (
            override ?? { en: entry?.english ?? source, ar: entry?.arabic || arabicDefaults[source] || '' }
        );
    }

    function update(settings: RangeSettings) {
        const cleaned = Object.fromEntries(
            Object.entries(settings).filter(([, item]) =>
                typeof item === 'string' ? item.length > 0 : item && Object.keys(item).length > 0,
            ),
        );
        change({ ...section, showcase: Object.keys(cleaned).length ? cleaned : undefined });
        setNotice('');
    }

    function updateSlide(next: RangeSlide) {
        update({ ...value, slides: setItem(value.slides ?? {}, code, next) });
    }

    function image(
        id: string,
        label: string,
        current: string | undefined,
        fallback: string,
        onChange: (image?: string) => void,
        sprite = false,
    ) {
        return (
            <ImageField
                id={id}
                label={label}
                value={current?.startsWith('upload:') ? '' : (current ?? (sprite ? '' : fallback))}
                file={current ? files[current] : undefined}
                fallbackPreview={sprite ? <Sprite name={fallback} /> : undefined}
                onUpload={(file) => {
                    const asset = upload(file);
                    if (asset) onChange(asset);
                }}
                onReset={current ? () => onChange(undefined) : undefined}
                resetLabel="Restore preset image"
                inline
            />
        );
    }

    return (
        <div className="range-editor">
            <div className="range-editor-heading">
                <div>
                    <h3>Slides</h3>
                    <p className="cms-hint">Choose a slide to edit and preview it.</p>
                </div>
                <button
                    className="cms-button"
                    type="button"
                    onClick={() => {
                        change({ ...section, showcase: undefined, copy: {}, productIds: null });
                        setNotice(
                            'Original showcase restored in the draft. Publish changes to make it live.',
                        );
                    }}
                >
                    <RotateCcw size={15} aria-hidden="true" /> Restore showcase preset
                </button>
            </div>
            <div className="range-editor-selectors">
                <div className="range-editor-field">
                    <label htmlFor="range-chapter-choice">Chapter</label>
                    <ChoiceDropdown
                        id="range-chapter-choice"
                        label="Chapter"
                        value={chapter.id}
                        options={rangePreset.chapters.map((item) => ({
                            value: item.id,
                            label: value.chapters?.[item.id]?.title?.en || item.title,
                        }))}
                        searchable={false}
                        className={inputClass}
                        onChange={(id) => {
                            const next = rangePreset.chapters.find((item) => item.id === id)?.slides[0];
                            if (next) setCode(next);
                        }}
                    />
                </div>
                <div className="range-editor-field">
                    <label htmlFor="range-slide-choice">Slide</label>
                    <ChoiceDropdown
                        id="range-slide-choice"
                        label="Slide"
                        value={code}
                        options={chapter.slides.map((item) => ({
                            value: item,
                            label:
                                value.slides?.[item]?.title?.en ||
                                defaults(rangePreset.slides[item].title).en,
                        }))}
                        searchable={false}
                        className={inputClass}
                        onChange={setCode}
                    />
                </div>
            </div>

            <Tabs
                value={tab}
                onValueChange={(next) => {
                    if (next) setTab(next);
                }}
            >
                <TabsList className="range-editor-tabs" aria-label="Showcase settings">
                    <TabsTab value="text">Text and link</TabsTab>
                    <TabsTab value="images">Images</TabsTab>
                    <TabsTab value="chapter">Chapter</TabsTab>
                </TabsList>
                <TabsPanel key={code + '-text'} value="text" className="range-editor-pane">
                    <RangeText
                        id="range-title"
                        label="Slide label"
                        value={slide.title}
                        fallback={defaults(preset.title)}
                        onChange={(title) => updateSlide(setValue(slide, 'title', title))}
                    />
                    <RangeText
                        id="range-subtitle"
                        label="Slide subtitle"
                        value={slide.subtitle}
                        fallback={defaults(preset.subtitle)}
                        onChange={(subtitle) => updateSlide(setValue(slide, 'subtitle', subtitle))}
                    />
                    <RangeText
                        id="range-action"
                        label="Button text"
                        value={slide.action}
                        fallback={chapterValue.title ?? defaults(chapter.title)}
                        onChange={(action) => updateSlide(setValue(slide, 'action', action))}
                    />
                    <RangeDestination
                        label="Button destination"
                        value={slide.href}
                        placeholder="Opens this product’s details"
                        onChange={(href) => updateSlide(setValue(slide, 'href', href))}
                    />
                    {Object.keys(slide).length > 0 && (
                        <button
                            type="button"
                            className="cms-button justify-self-start"
                            onClick={() => {
                                updateSlide({});
                                setNotice('Slide restored in the draft.');
                            }}
                        >
                            Restore slide preset
                        </button>
                    )}
                </TabsPanel>
                <TabsPanel key={code + '-images'} value="images" className="range-editor-pane">
                    <section
                        className="range-editor-image-section"
                        aria-labelledby="range-slide-images-title"
                    >
                        <h4 id="range-slide-images-title">Product images</h4>
                        <div className="range-editor-image-grid">
                            {image('range-pack', 'Main product image', slide.pack, preset.pack, (path) =>
                                updateSlide(setValue(slide, 'pack', path)),
                            )}
                            {image(
                                'range-tile',
                                'Slide thumbnail',
                                slide.tile,
                                preset.tile,
                                (path) => updateSlide(setValue(slide, 'tile', path)),
                                true,
                            )}
                        </div>
                    </section>
                    <section
                        className="range-editor-image-section"
                        aria-labelledby="range-floating-artwork-title"
                    >
                        <div>
                            <h4 id="range-floating-artwork-title">Floating artwork</h4>
                            <p className="cms-hint">Replace each piece around the product on this slide.</p>
                        </div>
                        <div className="range-editor-image-grid range-editor-artwork-grid">
                            {preset.pieces.map((name, index) => {
                                const slot = String(index + 1);
                                return (
                                    <div key={slot} className="min-w-0">
                                        {image(
                                            'range-float-' + slot,
                                            artworkLabel(name, preset.pieces, index),
                                            slide.pieces?.[slot],
                                            name,
                                            (path) => {
                                                const pieces = setValue(slide.pieces ?? {}, slot, path);
                                                updateSlide(
                                                    setValue(
                                                        slide,
                                                        'pieces',
                                                        Object.keys(pieces).length ? pieces : undefined,
                                                    ),
                                                );
                                            },
                                            true,
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                    <section
                        className="range-editor-image-section"
                        aria-labelledby="range-chapter-artwork-title"
                    >
                        <div>
                            <h4 id="range-chapter-artwork-title">Chapter background</h4>
                            <p className="cms-hint">
                                This artwork is shared by all slides in {chapterTitle}.
                            </p>
                        </div>
                        {image(
                            'range-brush',
                            'Background artwork',
                            chapterValue.brush,
                            chapter.brush,
                            (brush) =>
                                update({
                                    ...value,
                                    chapters: setItem(
                                        value.chapters ?? {},
                                        chapter.id,
                                        setValue(chapterValue, 'brush', brush),
                                    ),
                                }),
                        )}
                    </section>
                    <RangeText
                        id="range-alt"
                        label="Main image description"
                        value={slide.alt}
                        fallback={{ en: '', ar: '' }}
                        onChange={(alt) => updateSlide(setValue(slide, 'alt', alt))}
                    />
                </TabsPanel>
                <TabsPanel key={chapter.id} value="chapter" className="range-editor-pane">
                    <p className="cms-hint">These settings apply to every slide in {chapterTitle}.</p>
                    <RangeText
                        id="range-chapter-title"
                        label="Chapter heading"
                        value={chapterValue.title}
                        fallback={defaults(chapter.title)}
                        onChange={(title) =>
                            update({
                                ...value,
                                chapters: setItem(
                                    value.chapters ?? {},
                                    chapter.id,
                                    setValue(chapterValue, 'title', title),
                                ),
                            })
                        }
                    />
                    <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
                        <input
                            type="color"
                            className="size-10 cursor-pointer rounded-lg"
                            value={chapterValue.color ?? chapter.color}
                            onChange={(event) =>
                                update({
                                    ...value,
                                    chapters: setItem(
                                        value.chapters ?? {},
                                        chapter.id,
                                        setValue(
                                            chapterValue,
                                            'color',
                                            event.target.value === chapter.color
                                                ? undefined
                                                : event.target.value,
                                        ),
                                    ),
                                })
                            }
                        />
                        Background color
                    </label>
                    <RangeDestination
                        label="Chapter navigation destination"
                        value={chapterValue.navHref}
                        placeholder={'#range-' + chapter.id}
                        onChange={(navHref) =>
                            update({
                                ...value,
                                chapters: setItem(
                                    value.chapters ?? {},
                                    chapter.id,
                                    setValue(chapterValue, 'navHref', navHref),
                                ),
                            })
                        }
                    />
                    {Object.keys(chapterValue).length > 0 && (
                        <button
                            type="button"
                            className="cms-button justify-self-start"
                            onClick={() => {
                                update({
                                    ...value,
                                    chapters: setValue(value.chapters ?? {}, chapter.id, undefined),
                                });
                                setNotice('Chapter settings restored in the draft.');
                            }}
                        >
                            Restore chapter preset
                        </button>
                    )}
                </TabsPanel>
            </Tabs>
            <details>
                <summary>Shared links and accessibility labels</summary>
                <div className="range-editor-pane">
                    <RangeDestination
                        label="Browse all products destination"
                        value={value.browseHref}
                        placeholder={rangePreset.browseHref}
                        onChange={(href) => update(setValue(value, 'browseHref', href))}
                    />
                    <p className="cms-hint">
                        In navigation labels, {'{1}'} stands for the chapter and {'{2}'} for the product.
                    </p>
                    {(Object.keys(sharedFields) as (keyof typeof sharedFields)[]).map((key) => (
                        <RangeText
                            key={key}
                            id={'range-label-' + key}
                            label={sharedFields[key]}
                            value={value.labels?.[key]}
                            fallback={defaults(rangePreset.labels[key])}
                            onChange={(label) =>
                                update({ ...value, labels: setValue(value.labels ?? {}, key, label) })
                            }
                        />
                    ))}
                </div>
            </details>
            <p className="cms-hint" role="status">
                {notice}
            </p>
        </div>
    );
}
