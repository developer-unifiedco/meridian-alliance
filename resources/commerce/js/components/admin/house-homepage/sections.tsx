import { Button } from '@ui-sdk/react/button';
import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
    DialogTrigger,
} from '@ui-sdk/react/dialog';
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ChoiceDropdown, type Choice } from '@/components/choice-dropdown';
import { type CatalogueCard, type Records } from '@/data/homepage';
import { HouseSectionView } from '@/storefront/house-section-view';
import { ProductCard } from '@/storefront/fragrance-edits';
import type { Fragrance } from '@/storefront/fragrances';
import { BottlePurchase } from '@/storefront/bottle-purchase';
import {
    houseProducts,
    sectionContent,
    sectionHref,
    sectionText,
    templateContent,
    type HousePreset,
    type HouseSection,
    type SectionContent,
    type SectionItem,
    type SectionSource,
} from '@/storefront/house-sections';
import type {
    HouseCatalogue,
    HouseHomepage,
} from '@/storefront/homepage-content';
import {
    fieldClass,
    FieldError,
    ImageField,
    secondaryButton,
    TextField,
} from './fields';

const sourceOptions: Choice[] = [
    { value: 'products', label: 'Products' },
    { value: 'categories', label: 'Categories' },
    { value: 'collections', label: 'Collections' },
];
type CatalogueSource = Exclude<SectionSource, 'preset'>;
type Selection = Pick<HouseSection, 'source' | 'items'>;

function catalogueSource(section: HouseSection): CatalogueSource {
    if (section.source !== 'preset') return section.source;
    if (section.template === 'families') return 'categories';
    if (section.template === 'categories') return 'collections';
    return 'products';
}
const labels: Record<string, string> = {
    title: 'Heading',
    name: 'Heading',
    accent: 'Highlighted heading',
    occasionTitle: 'Occasion links heading',
    introduction: 'Introduction',
    actionLabel: 'Button label',
    actionHref: 'Button destination',
    eyebrow: 'Text above the heading',
    image: 'Section photo',
    backgroundImage: 'Background photo',
    imageAlt: 'Image description',
    notes: 'Fragrance notes',
    products: 'Products',
    productId: 'Product',
    label: 'Label',
    href: 'Link destination',
};

const primaryButton =
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-admin-selected px-3 text-sm font-semibold text-admin-on-selected disabled:opacity-45';

function copyTemplate(
    page: HouseHomepage,
    section: HouseSection,
): SectionContent {
    const result = structuredClone(templateContent(page, section.template));
    if (section.template === 'hero') delete result.scenes;
    return result;
}

function move<T>(items: T[], index: number, direction: number) {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + direction, 0, item);
    return next;
}

function RowControls({
    name,
    index,
    count,
    shift,
    remove,
}: {
    name: string;
    index: number;
    count: number;
    shift: (offset: number) => void;
    remove: () => void;
}) {
    return (
        <div className="flex shrink-0 gap-1">
            <Button
                type="button"
                className={secondaryButton}
                aria-label={`Move ${name} up`}
                disabled={index === 0}
                onClick={() => shift(-1)}
            >
                <ArrowUp aria-hidden="true" className="size-4" />
            </Button>
            <Button
                type="button"
                className={secondaryButton}
                aria-label={`Move ${name} down`}
                disabled={index === count - 1}
                onClick={() => shift(1)}
            >
                <ArrowDown aria-hidden="true" className="size-4" />
            </Button>
            <Button
                type="button"
                className={secondaryButton}
                aria-label={`Remove ${name}`}
                onClick={remove}
            >
                <Trash2 aria-hidden="true" className="size-4" />
            </Button>
        </div>
    );
}

function usePreviewUrls(files: Record<string, File>) {
    const [urls, setUrls] = useState<Record<string, string>>({});
    useEffect(() => {
        const next = Object.fromEntries(
            Object.entries(files).map(([id, file]) => [
                `upload:${id}`,
                URL.createObjectURL(file),
            ]),
        );
        setUrls(next);
        return () =>
            Object.values(next).forEach((url) => URL.revokeObjectURL(url));
    }, [files]);
    return urls;
}

function previewMedia<T>(value: T, urls: Record<string, string>): T {
    if (typeof value === 'string')
        return (urls[value] ?? (value.startsWith('upload:') ? '' : value)) as T;
    if (Array.isArray(value))
        return value.map((item) => previewMedia(item, urls)) as T;
    if (value && typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value).map(([key, item]) => [
                key,
                previewMedia(item, urls),
            ]),
        ) as T;
    }
    return value;
}

export function HouseSectionEditor({
    draft,
    display,
    defaults,
    catalogue,
    records: suppliedRecords,
    linkedTiles,
    files,
    errors,
    onSections,
    onPresets,
    onImage,
    openHero,
}: {
    draft: HouseHomepage;
    display: HouseHomepage;
    defaults: HouseHomepage;
    catalogue: HouseCatalogue;
    records: Records;
    linkedTiles: Record<string, string>;
    files: Record<string, File>;
    errors: Record<string, string>;
    onSections: (sections: HouseSection[]) => void;
    onPresets: (presets: HousePreset[]) => void;
    onImage: (file: File, path: string) => string | undefined;
    openHero: () => void;
}) {
    const [selectedId, setSelectedId] = useState(draft.sections[0]?.id);
    const [selectedTemplate, setSelectedTemplate] = useState('');
    const [addingSection, setAddingSection] = useState(false);
    const [selectedPreset, setSelectedPreset] = useState('original');
    const [presetName, setPresetName] = useState('');
    const [remembered, setRemembered] = useState<Records>({});
    const [message, setMessage] = useState('');
    const uploads = usePreviewUrls(files);
    const [selections, setSelections] = useState<Record<string, Selection>>({});
    const active =
        draft.sections.find((section) => section.id === selectedId) ??
        draft.sections[0];
    const index = active ? draft.sections.indexOf(active) : -1;
    const path = `homepage.sections.${index}`;
    const products = useMemo(() => {
        const list = houseProducts(draft, catalogue);
        return new Map(list.map((product) => [product.id, product]));
    }, [draft, catalogue]);
    const productFor = (id: string) =>
        products.get(catalogue.references[id] ?? id);
    const catalogueProducts = useMemo(
        () =>
            Object.fromEntries(
                catalogue.products.map((product) => [
                    `products:${product.id.replace(/^catalogue:/, '')}`,
                    {
                        value: product.id.replace(/^catalogue:/, ''),
                        label: product.name,
                        image: product.image,
                        detail: product.family,
                        href: product.href,
                        price: product.price,
                    },
                ]),
            ),
        [catalogue.products],
    );
    const records = { ...catalogueProducts, ...suppliedRecords, ...remembered };
    const page = {
        ...display,
        sections: draft.sections,
        hero: {
            ...display.hero,
            scenes: display.hero.scenes.map((scene) => {
                const product = productFor(scene.productId || scene.id);
                return product
                    ? {
                          ...scene,
                          name: scene.name || product.name,
                          notes:
                              scene.notes ||
                              product.notes.filter(Boolean).join(' · '),
                          bottleImage: scene.bottleImage || product.image,
                      }
                    : scene;
            }),
        },
    };
    const content = active ? sectionContent(page, active) : {};
    const source = active ? catalogueSource(active) : 'products';
    const tiles = Object.entries(
        (content.tiles ?? {}) as Record<string, SectionContent>,
    );
    const productIds = Array.isArray(content.products)
        ? content.products.map(sectionText)
        : active?.template === 'hero'
          ? page.hero.scenes.map((scene) => scene.productId || scene.id)
          : [
                sectionText(content.productId),
                ...tiles.map(([, tile]) => sectionText(tile.productId)),
            ];
    const items =
        active?.source === 'preset'
            ? [
                  ...new Set(
                      source === 'products'
                          ? productIds.map(
                                (id) =>
                                    productFor(id)?.id.match(
                                        /^catalogue:([1-9]\d*)$/,
                                    )?.[1],
                            )
                          : tiles.map(
                                ([key, tile]) =>
                                    sectionText(tile.href).match(
                                        new RegExp(
                                            `^/discover/${source}/([1-9]\\d*)/?$`,
                                        ),
                                    )?.[1] ?? linkedTiles[`${source}:${key}`],
                            ),
                  ),
              ].flatMap((record) =>
                  record && records[`${source}:${record}`] ? [{ record }] : [],
              )
            : (active?.items ?? []);

    function patch(changes: Partial<HouseSection>) {
        if (!active) return;
        onSections(
            draft.sections.map((section) =>
                section.id === active.id ? { ...section, ...changes } : section,
            ),
        );
    }

    function changeSource(next: CatalogueSource) {
        if (!active || next === source) return;
        setSelections((previous) => ({
            ...previous,
            [`${active.id}:${source}`]: {
                source: active.source,
                items: active.items,
            },
        }));
        patch(
            selections[`${active.id}:${next}`] ?? { source: next, items: [] },
        );
    }

    function changeItems(next: SectionItem[]) {
        patch({ source, items: next });
    }

    function changeCopy(key: string, value: unknown, parent?: string) {
        const copy = { ...active?.content };
        if (parent) {
            const [group, id] = parent.split('.');
            const list = copy[group] as
                | Record<string, SectionContent>
                | undefined;
            copy[group] = { ...list, [id]: { ...list?.[id], [key]: value } };
        } else {
            copy[key] = value;
        }
        patch({ content: copy });
    }

    function addSection() {
        const template = defaults.sections.find(
            (section) => section.id === selectedTemplate,
        );
        if (!template || draft.sections.length >= 30) return;
        const anchors = new Set(
            draft.sections.flatMap((section) => [
                section.anchor,
                section.occasionAnchor,
            ]),
        );
        const ids = new Set(draft.sections.map((section) => section.id));
        let suffix = 1;
        let id = template.id;
        while (
            ids.has(id) ||
            anchors.has(id) ||
            (template.occasionAnchor &&
                anchors.has(
                    suffix === 1
                        ? template.occasionAnchor
                        : `${template.occasionAnchor}-${suffix}`,
                ))
        ) {
            suffix += 1;
            id = `${template.id}-${suffix}`;
        }
        const section = {
            ...structuredClone(template),
            id,
            anchor: id,
            ...(template.occasionAnchor && suffix > 1
                ? { occasionAnchor: `${template.occasionAnchor}-${suffix}` }
                : {}),
            content: copyTemplate(defaults, template),
        };
        onSections([...draft.sections, section]);
        setSelectedId(id);
        setAddingSection(false);
        setMessage(`${section.name} added to the draft.`);
    }

    function applyPreset() {
        const sections =
            selectedPreset === 'original'
                ? defaults.sections.map((section) => ({
                      ...section,
                      content: copyTemplate(defaults, section),
                  }))
                : draft.sectionPresets.find(
                      (preset) => preset.id === selectedPreset,
                  )?.sections;
        if (!sections) return;
        onSections(structuredClone(sections));
        setSelections({});
        setSelectedId(sections[0]?.id);
        setMessage('Preset applied to the draft.');
    }

    function savePreset() {
        const name = presetName.trim();
        if (!name || draft.sectionPresets.length >= 6) return;
        const id = `preset-${crypto.randomUUID?.() ?? Date.now().toString(36)}`;
        const sections = draft.sections.map((section) => {
            const content = sectionContent(draft, section);
            if (section.template === 'hero') delete content.scenes;
            return { ...section, content };
        });
        onPresets([...draft.sectionPresets, { id, name, sections }]);
        setSelectedPreset(id);
        setPresetName('');
        setMessage('Preset added to the draft. Publish to save it.');
    }

    function imageField(
        id: string,
        label: string,
        value: string,
        onChange: (value: string) => void,
        fallback = '',
    ) {
        return (
            <ImageField
                id={id}
                label={label}
                value={value || fallback}
                file={files[value.replace(/^upload:/, '')]}
                onUpload={(file) => {
                    const entry = onImage(file, id);
                    if (entry) onChange(entry);
                }}
                onReset={
                    value && value !== fallback
                        ? () => onChange(fallback)
                        : undefined
                }
                resetLabel="Use default photo"
                error={errors[id]}
            />
        );
    }

    function copyField(key: string, value: unknown, group?: string) {
        const id = `${path}.content.${group ? group + '.' : ''}${key}`;
        const label = labels[key] ?? key;
        const change = (next: unknown) => changeCopy(key, next, group);
        if (key === 'products' || key === 'productId') return null;
        if (key === 'image' || key.endsWith('Image')) {
            const fallback = active
                ? templateContent(defaults, active.template)
                : {};
            const original = group
                ? group
                      .split('.')
                      .reduce<unknown>(
                          (item, part) =>
                              item && typeof item === 'object'
                                  ? Reflect.get(item, part)
                                  : undefined,
                          fallback,
                      )
                : fallback;
            const defaultImage =
                original && typeof original === 'object'
                    ? Reflect.get(original, key)
                    : '';
            return (
                <div key={id}>
                    {imageField(
                        id,
                        label,
                        sectionText(value),
                        change,
                        typeof defaultImage === 'string' ? defaultImage : '',
                    )}
                </div>
            );
        }
        return (
            <TextField
                key={id}
                id={id}
                label={label}
                value={sectionText(value)}
                onChange={change}
                multiline={key === 'notes' || key === 'introduction'}
                link={/href$/i.test(key)}
                error={errors[id]}
            />
        );
    }

    function itemField(item: SectionItem, itemIndex: number) {
        const card = records[`${source}:${item.record}`];
        const label = card?.label ?? `Catalogue item ${item.record}`;
        const itemPath = `${path}.items.${itemIndex}`;
        const update = (changes: Partial<SectionItem>) =>
            changeItems(
                items.map((value, i) =>
                    i === itemIndex ? { ...value, ...changes } : value,
                ),
            );

        return (
            <div key={item.record} className="px-3 py-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                        {card?.image && (
                            <img
                                src={card.image}
                                alt=""
                                width={32}
                                height={32}
                                loading="lazy"
                                className="size-8 shrink-0 rounded-md object-cover"
                            />
                        )}
                        <p className="min-w-0 text-sm font-medium wrap-anywhere">
                            {label}
                        </p>
                    </div>
                    <RowControls
                        name={label}
                        index={itemIndex}
                        count={items.length}
                        shift={(offset) =>
                            changeItems(move(items, itemIndex, offset))
                        }
                        remove={() =>
                            changeItems(
                                items.filter(
                                    (value) => value.record !== item.record,
                                ),
                            )
                        }
                    />
                </div>
                <details className="mt-1">
                    <summary className="min-h-9 cursor-pointer rounded-md py-1.5 text-sm text-admin-muted hover:text-admin-ink">
                        Edit card copy and photo
                    </summary>
                    <div className="grid gap-3 pt-2">
                        <TextField
                            id={itemPath + '.label'}
                            label="Card title"
                            value={item.label ?? ''}
                            fallback={label}
                            error={errors[itemPath + '.label']}
                            onChange={(value) => update({ label: value })}
                        />
                        <TextField
                            id={itemPath + '.detail'}
                            label="Card description"
                            value={item.detail ?? ''}
                            fallback={card?.detail}
                            error={errors[itemPath + '.detail']}
                            multiline
                            onChange={(value) => update({ detail: value })}
                        />
                        {imageField(
                            itemPath + '.image',
                            'Card photo',
                            item.image ?? '',
                            (value) =>
                                update({
                                    image: value === card?.image ? '' : value,
                                }),
                            card?.image,
                        )}
                    </div>
                </details>
            </div>
        );
    }

    const availableTemplates = defaults.sections.filter(
        (template) =>
            template.id !== 'hero' ||
            !draft.sections.some((section) => section.template === 'hero'),
    );
    const previewPage = previewMedia(page, uploads);
    const previewSection = active && previewMedia(active, uploads);
    const buy = ({ product }: Fragrance) => {
        const variant = product?.variants[0];
        return product && variant ? (
            <BottlePurchase
                product={product}
                selected={variant}
                addLabel={draft.shopping.addToBag}
                onChoose={() => {}}
                onAdd={() => {}}
            />
        ) : null;
    };

    return (
        <div className="space-y-4">
            <section
                className="admin-glass-card grid min-w-0 gap-3 rounded-2xl p-4 sm:p-5"
                aria-labelledby="homepage-layout-tools"
            >
                <h2
                    id="homepage-layout-tools"
                    className="text-base font-semibold"
                >
                    Sections
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                    {active && (
                        <>
                            <ChoiceDropdown
                                id="home-active-section"
                                label="Section to edit"
                                value={active.id}
                                onChange={setSelectedId}
                                options={draft.sections.map(
                                    ({ id, name, anchor }) => ({
                                        value: id,
                                        label: `${name} · #${anchor}`,
                                    }),
                                )}
                                className={`${fieldClass} max-w-lg min-w-40 flex-1`}
                            />
                            <RowControls
                                name={active.name || 'section'}
                                index={index}
                                count={draft.sections.length}
                                shift={(offset) =>
                                    onSections(
                                        move(draft.sections, index, offset),
                                    )
                                }
                                remove={() => {
                                    const next = draft.sections.filter(
                                        (section) => section.id !== active.id,
                                    );
                                    setSelectedId(
                                        next[Math.min(index, next.length - 1)]
                                            ?.id,
                                    );
                                    onSections(next);
                                    setMessage(
                                        `${active.name} removed from the draft.`,
                                    );
                                }}
                            />
                        </>
                    )}
                    <Dialog
                        open={addingSection}
                        onOpenChange={(open) => {
                            if (open) setSelectedTemplate('');
                            setAddingSection(open);
                        }}
                    >
                        <DialogTrigger
                            type="button"
                            className={`${secondaryButton} ml-auto`}
                            disabled={draft.sections.length >= 30}
                        >
                            <Plus className="size-4" aria-hidden="true" /> Add
                            section
                        </DialogTrigger>
                        <DialogBackdrop className="admin-modal-backdrop motion-reduce:animate-none" />
                        <DialogContent
                            initialFocus="content"
                            className="admin-glass-dialog fixed inset-0 z-[61] m-auto h-fit max-h-[88dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto overscroll-contain motion-reduce:animate-none"
                        >
                            <div className="grid gap-4 px-5 py-5">
                                <DialogTitle className="text-lg font-semibold text-admin-ink">
                                    Add section
                                </DialogTitle>
                                <div className="grid gap-1.5">
                                    <label
                                        htmlFor="home-template"
                                        className="text-sm font-medium"
                                    >
                                        Section template
                                    </label>
                                    <ChoiceDropdown
                                        id="home-template"
                                        label="Section template"
                                        popupClassName="homepage-template-popup"
                                        value={selectedTemplate}
                                        onChange={setSelectedTemplate}
                                        options={availableTemplates.map(
                                            ({ id, name }) => ({
                                                value: id,
                                                label: name,
                                            }),
                                        )}
                                        className={fieldClass}
                                    />
                                </div>
                            </div>
                            <div className="flex flex-wrap justify-end gap-2 border-t border-admin-line px-5 py-3">
                                <DialogClose
                                    type="button"
                                    className={secondaryButton}
                                >
                                    Cancel
                                </DialogClose>
                                <Button
                                    type="button"
                                    className={primaryButton}
                                    disabled={!selectedTemplate}
                                    onClick={addSection}
                                >
                                    Add section
                                </Button>
                            </div>
                        </DialogContent>
                    </Dialog>
                </div>
                <details className="group border-t border-admin-line">
                    <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-md text-sm font-medium text-admin-muted hover:text-admin-ink [&::-webkit-details-marker]:hidden">
                        <ChevronDown
                            className="size-4 group-open:rotate-180"
                            aria-hidden="true"
                        />
                        Layout presets
                    </summary>
                    <div className="grid max-w-xl min-w-0 gap-3 pb-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <ChoiceDropdown
                                id="home-preset"
                                label="Layout preset"
                                value={selectedPreset}
                                onChange={setSelectedPreset}
                                options={[
                                    {
                                        value: 'original',
                                        label: 'Original homepage',
                                    },
                                    ...draft.sectionPresets.map(
                                        ({ id, name }) => ({
                                            value: id,
                                            label: name,
                                        }),
                                    ),
                                ]}
                                className={`${fieldClass} min-w-40 flex-1`}
                            />
                            <Button
                                type="button"
                                className={secondaryButton}
                                onClick={applyPreset}
                            >
                                Apply preset
                            </Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                className={`${fieldClass} min-w-40 flex-1`}
                                aria-label="Preset name"
                                name="preset-name"
                                autoComplete="off"
                                placeholder="Name this layout…"
                                value={presetName}
                                maxLength={100}
                                onChange={(event) =>
                                    setPresetName(event.target.value)
                                }
                            />
                            <Button
                                type="button"
                                className={secondaryButton}
                                disabled={
                                    !presetName.trim() ||
                                    draft.sectionPresets.length >= 6
                                }
                                onClick={savePreset}
                            >
                                Save preset
                            </Button>
                        </div>
                        {selectedPreset !== 'original' && (
                            <Button
                                type="button"
                                className={`${secondaryButton} justify-self-start`}
                                onClick={() => {
                                    onPresets(
                                        draft.sectionPresets.filter(
                                            (preset) =>
                                                preset.id !== selectedPreset,
                                        ),
                                    );
                                    setSelectedPreset('original');
                                }}
                            >
                                Remove preset
                            </Button>
                        )}
                    </div>
                </details>
                <p
                    role="status"
                    className="text-sm text-admin-muted empty:hidden"
                >
                    {message}
                </p>
            </section>
            {!active && (
                <p className="px-1 py-5 text-sm text-admin-muted">
                    Add a section to start building the homepage.
                </p>
            )}
            {active && previewSection && (
                <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.16fr)]">
                    <section
                        className="admin-glass-card grid min-w-0 content-start gap-4 rounded-2xl p-4 sm:p-5"
                        aria-label="Section settings"
                    >
                        <div className="grid gap-4 sm:grid-cols-2">
                            <TextField
                                id={path + '.name'}
                                label="Section name"
                                value={active.name}
                                onChange={(value) => patch({ name: value })}
                                error={errors[path + '.name']}
                            />
                            <TextField
                                id={path + '.anchor'}
                                label="Section anchor (#)"
                                value={active.anchor}
                                onChange={(value) =>
                                    patch({ anchor: value.replace(/^#/, '') })
                                }
                                error={errors[path + '.anchor']}
                            />
                        </div>
                        {active.template === 'categories' && (
                            <TextField
                                id={path + '.occasionAnchor'}
                                label="Occasion links anchor (#)"
                                value={active.occasionAnchor ?? ''}
                                onChange={(value) =>
                                    patch({
                                        occasionAnchor: value.replace(/^#/, ''),
                                    })
                                }
                                error={errors[path + '.occasionAnchor']}
                            />
                        )}
                        <div className="grid gap-3 border-t border-admin-line pt-3 sm:grid-cols-2">
                            <div className="grid content-start gap-1.5">
                                <label
                                    className="text-sm font-medium"
                                    htmlFor={path + '.source'}
                                >
                                    Content type
                                </label>
                                <ChoiceDropdown
                                    id={path + '.source'}
                                    label="Content type"
                                    options={sourceOptions}
                                    searchable={false}
                                    value={source}
                                    onChange={(next) =>
                                        changeSource(next as CatalogueSource)
                                    }
                                    className={fieldClass}
                                />
                            </div>
                            <div className="grid content-start gap-1.5">
                                <label
                                    className="text-sm font-medium"
                                    htmlFor={path + '.items'}
                                >
                                    Choose {source}
                                </label>
                                <ChoiceDropdown
                                    id={path + '.items'}
                                    label={source}
                                    placeholder={`Choose ${source}`}
                                    multiple
                                    value={items.map((item) => item.record)}
                                    options={items.flatMap(
                                        (item) =>
                                            records[
                                                `${source}:${item.record}`
                                            ] ?? [],
                                    )}
                                    source={`/admin/homepage/options/${source}`}
                                    className={fieldClass}
                                    aria-invalid={!!errors[path + '.items']}
                                    aria-describedby={
                                        errors[path + '.items']
                                            ? path + '.items-error'
                                            : undefined
                                    }
                                    onChange={(values, choices) => {
                                        if (values.length > 24) {
                                            setMessage(
                                                'Choose up to 24 entries per section.',
                                            );
                                            return;
                                        }
                                        setMessage('');
                                        setRemembered((current) => ({
                                            ...current,
                                            ...Object.fromEntries(
                                                (
                                                    choices as CatalogueCard[]
                                                ).map((card) => [
                                                    `${source}:${card.value}`,
                                                    card,
                                                ]),
                                            ),
                                        }));
                                        const previous = new Map(
                                            items.map((item) => [
                                                item.record,
                                                item,
                                            ]),
                                        );
                                        changeItems(
                                            values.map(
                                                (record) =>
                                                    previous.get(record) ?? {
                                                        record,
                                                    },
                                            ),
                                        );
                                    }}
                                />
                                <FieldError
                                    id={path + '.items'}
                                    error={errors[path + '.items']}
                                />
                            </div>
                        </div>
                        {items.length > 0 && (
                            <div className="divide-y divide-admin-line rounded-xl border border-admin-line">
                                {items.map(itemField)}
                            </div>
                        )}
                        <h3 className="border-t border-admin-line pt-3 text-sm font-semibold">
                            Section copy and photos
                        </h3>
                        <div className="grid min-w-0 gap-3">
                            {Object.entries(content).map(([key, value]) => {
                                if (key === 'scenes')
                                    return (
                                        active.source === 'preset' && (
                                            <Button
                                                key={key}
                                                type="button"
                                                className={`${secondaryButton} justify-self-start`}
                                                onClick={openHero}
                                            >
                                                Edit hero slides
                                            </Button>
                                        )
                                    );
                                if (key === 'tiles') {
                                    if (active.source !== 'preset') return null;
                                    return Object.entries(
                                        value as Record<string, SectionContent>,
                                    ).map(([id, tile]) => (
                                        <details
                                            key={id}
                                            className="rounded-xl border border-admin-line px-3"
                                        >
                                            <summary className="min-h-10 cursor-pointer py-2 text-sm">
                                                {sectionText(tile.label) ||
                                                    id.replaceAll('-', ' ')}
                                            </summary>
                                            <div className="grid gap-3 pb-3">
                                                {Object.entries(tile).map(
                                                    ([field, item]) =>
                                                        copyField(
                                                            field,
                                                            item,
                                                            `tiles.${id}`,
                                                        ),
                                                )}
                                            </div>
                                        </details>
                                    ));
                                }
                                if (
                                    active.source !== 'preset' &&
                                    [
                                        'productId',
                                        'products',
                                        'eyebrow',
                                        'actionLabel',
                                        'actionHref',
                                    ].includes(key)
                                )
                                    return null;
                                return copyField(key, value);
                            })}
                        </div>
                    </section>
                    <section
                        className="admin-glass-card min-w-0 rounded-2xl p-3 sm:p-4 xl:sticky xl:top-4"
                        aria-label="Live section preview"
                    >
                        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 px-1">
                            <h2 className="text-base font-semibold">
                                Live preview
                            </h2>
                            <span className="text-sm text-admin-muted">
                                #{active.anchor}
                            </span>
                        </div>
                        <div
                            className="house-storefront house-admin-preview overflow-hidden rounded-xl"
                            data-testid="house-section-preview"
                            inert
                        >
                            <HouseSectionView
                                section={previewSection}
                                homepage={previewPage}
                                records={records}
                                productFor={productFor}
                                detailHref={(product) => product.product?.href}
                                linkTo={(href) =>
                                    sectionHref(href, draft.sections)
                                }
                                purchaseControls={buy}
                                preview
                                renderCard={(product, family) => (
                                    <ProductCard
                                        key={product.id}
                                        product={product}
                                        href={product.product?.href}
                                        showFamily={family}
                                    >
                                        {buy(product)}
                                    </ProductCard>
                                )}
                            />
                        </div>
                    </section>
                </div>
            )}
            {!active && (
                <p className="px-1 py-2 text-sm text-admin-muted">
                    Add a section or apply a layout preset to start.
                </p>
            )}
        </div>
    );
}
