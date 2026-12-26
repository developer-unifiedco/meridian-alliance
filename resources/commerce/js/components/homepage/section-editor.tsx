import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
    ChoiceDropdown,
    choicesFromLabels,
} from '@/components/choice-dropdown';
import {
    displayItem,
    palette,
    catalogueSources,
    defaultTileSource,
    sources,
    type CatalogueCard,
    type Item,
    type Records,
    type Section,
    type Source,
} from '@/data/homepage';
import { BlockPreview } from './block-preview';

export function TextField({
    label,
    value,
    onChange,
    multiline = false,
    placeholder,
    maxLength,
}: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    multiline?: boolean;
    placeholder?: string;
    maxLength?: number;
}) {
    const props = {
        value,
        placeholder,
        maxLength,
        onChange: (
            e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
        ) => onChange(e.target.value),
    };
    return (
        <label className="cms-field">
            <span>{label}</span>
            {multiline ? (
                <textarea rows={3} {...props} />
            ) : (
                <input type="text" {...props} />
            )}
        </label>
    );
}
export function moved<T>(items: T[], from: number, to: number) {
    const copy = [...items];
    copy.splice(to, 0, ...copy.splice(from, 1));
    return copy;
}
export function RowActions({
    name,
    index,
    count,
    onMove,
    onRemove,
}: {
    name: string;
    index: number;
    count: number;
    onMove: (i: number) => void;
    onRemove: () => void;
}) {
    return (
        <div className="cms-row-actions">
            {[
                [-1, 'up'],
                [1, 'down'],
            ].map(([delta, direction]) => (
                <button
                    key={direction}
                    type="button"
                    aria-label={'Move ' + name + ' ' + direction}
                    title={'Move ' + direction}
                    disabled={
                        index + Number(delta) < 0 ||
                        index + Number(delta) >= count
                    }
                    onClick={() => onMove(index + Number(delta))}
                >
                    {direction === 'up' ? <ArrowUp /> : <ArrowDown />}
                </button>
            ))}
            <button
                type="button"
                aria-label={'Remove ' + name}
                title="Remove"
                onClick={onRemove}
            >
                <Trash2 />
            </button>
        </div>
    );
}

type Media = {
    previews: Record<string, string>;
    upload: (file: File) => string;
};
function ImageField({
    value,
    onChange,
    media,
    fallback,
}: {
    value?: string;
    onChange: (v: string) => void;
    media: Media;
    fallback?: string;
}) {
    const [error, setError] = useState('');
    const image = media.previews[value || ''] || value || fallback;
    return (
        <div className="cms-image">
            {image && <img src={image} alt="Image preview" />}
            <div>
                <label className="cms-field">
                    <span>Image · JPEG, PNG or WebP, up to 2 MB</span>
                    <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 2048 * 1024) {
                                setError('Choose an image under 2 MB.');
                                return;
                            }
                            setError('');
                            onChange(media.upload(file));
                            e.target.value = '';
                        }}
                    />
                </label>
                {value && (
                    <button
                        type="button"
                        className="cms-link"
                        onClick={() => onChange('')}
                    >
                        {fallback
                            ? 'Use default image'
                            : 'Remove image override'}
                    </button>
                )}
                {!value && fallback && <small>Using default image</small>}
                {error && <p role="alert">{error}</p>}
            </div>
        </div>
    );
}

const fieldNames: Record<string, string> = {
    eyebrow: 'Text above heading',
    title: 'Heading',
    description: 'Description',
    button: 'Button label',
    buttonLink: 'Button destination',
    secondaryButton: 'Secondary link label',
    secondaryLink: 'Secondary link destination',
    asideEyebrow: 'Side panel label',
    asideTitle: 'Side panel heading',
    asideText: 'Side panel description',
    seal: 'Circular link label',
    sealLink: 'Circular link destination',
    message: 'Marquee text',
    imageAlt: 'Image description',
    shelfEyebrow: 'Shelf label',
    shelfTitle: 'Shelf heading',
    note: 'Supporting text',
    placeholder: 'Email placeholder',
    successMessage: 'Signup confirmation',
};
export function SectionEditor({
    section,
    change,
    records,
    remember,
    media,
    onApply,
    onCancel,
    isNew,
}: {
    section: Section;
    change: (s: Section) => void;
    records: Records;
    remember: (key: string, r: CatalogueCard) => void;
    media: Media;
    onApply: () => void;
    onCancel: () => void;
    isNew: boolean;
}) {
    const set = (patch: Partial<Section>) => change({ ...section, ...patch });
    const [sourceDrafts, setSourceDrafts] = useState<
        Partial<Record<Source, Item[]>>
    >({});
    const [newTab, setNewTab] = useState('');
    const setItem = (index: number, patch: Partial<Item>) =>
        set({
            items: section.items.map((item, i) =>
                i === index ? { ...item, ...patch } : item,
            ),
        });
    const setField = (key: string, value: string) =>
        set({ fields: { ...section.fields, [key]: value } });
    const preview = {
        ...section,
        fields: { ...section.fields },
        items: section.items.map((item) => ({
            ...item,
            image: media.previews[item.image || ''] || item.image,
        })),
    };
    if (preview.fields.image)
        preview.fields.image =
            media.previews[preview.fields.image] || preview.fields.image;
    const defaultSource = defaultTileSource(section.layout);
    const hasOverlaidLabels = [
        'tiles',
        'concerns',
        'chooser',
        'campaign',
    ].includes(section.layout);
    const hasProductGrid =
        ['shelf', 'tabs', 'spotlight'].includes(section.layout) ||
        (section.layout === 'hero' && section.items.length > 1) ||
        (['marquee', 'statement', 'newsletter'].includes(section.layout) &&
            section.items.length > 0);
    const [pendingType, setPendingType] = useState(defaultSource);
    const legacyTiles = !!defaultSource && section.source === 'editorial';
    const source =
        (legacyTiles && (pendingType ?? defaultSource)) || section.source;
    const items = legacyTiles ? [] : section.items;
    const itemPanel = (
        <section className="cms-panel">
            <h2>{defaultSource ? 'Tiles' : 'Section items'}</h2>
            <div className="cms-field">
                <span>
                    {defaultSource
                        ? 'What should these tiles show?'
                        : 'Content source'}
                </span>
                <ChoiceDropdown
                    label={defaultSource ? 'Tile type' : 'Content source'}
                    options={choicesFromLabels(
                        defaultSource ? catalogueSources : sources,
                    )}
                    value={source}
                    onChange={(v) => {
                        if (legacyTiles) {
                            setPendingType(v as keyof typeof catalogueSources);
                            return;
                        }
                        setSourceDrafts({
                            ...sourceDrafts,
                            [source]: section.items,
                        });
                        set({
                            source: v as Source,
                            items: sourceDrafts[v as Source] || [],
                        });
                    }}
                />
            </div>
            {source !== 'editorial' && (
                <div className="cms-field">
                    <span>{sources[source]} to show</span>
                    <ChoiceDropdown
                        multiple
                        label={sources[source]}
                        source={'/admin/homepage/options/' + source}
                        value={items.map((item) => String(item.record))}
                        onChange={(values, options) => {
                            for (const option of options) {
                                remember(
                                    source + ':' + option.value,
                                    option as CatalogueCard,
                                );
                            }
                            set({
                                source,
                                items: values.map(
                                    (value) =>
                                        items.find(
                                            (item) =>
                                                item.record === Number(value),
                                        ) ?? { record: Number(value) },
                                ),
                            });
                        }}
                    />
                </div>
            )}
            {legacyTiles && section.items.length > 0 && (
                <p className="cms-hint">
                    Choosing the first record replaces the current tiles in this
                    section.
                </p>
            )}
            {items.map((item, i) => {
                const card = records[source + ':' + item.record];
                const title =
                    source === 'editorial'
                        ? item.label || 'Item ' + (i + 1)
                        : card?.label || 'Unavailable record #' + item.record;
                return (
                    <div className="cms-item" key={item.record ?? i}>
                        <div className="cms-item-head">
                            <strong>{title}</strong>
                            <RowActions
                                name={title}
                                index={i}
                                count={items.length}
                                onMove={(j) =>
                                    set({ items: moved(items, i, j) })
                                }
                                onRemove={() =>
                                    set({
                                        items: items.filter((_, j) => j !== i),
                                    })
                                }
                            />
                        </div>
                        {source === 'editorial' && (
                            <div className="cms-form">
                                <TextField
                                    label={
                                        section.layout === 'faq'
                                            ? 'Question'
                                            : 'Display label'
                                    }
                                    value={item.label || ''}
                                    maxLength={300}
                                    onChange={(label) => setItem(i, { label })}
                                />
                                <TextField
                                    label={
                                        section.layout === 'faq'
                                            ? 'Answer'
                                            : 'Caption or description'
                                    }
                                    value={item.detail || ''}
                                    multiline
                                    onChange={(detail) =>
                                        setItem(i, { detail })
                                    }
                                />
                                <TextField
                                    label="Link destination"
                                    value={item.href || ''}
                                    onChange={(href) => setItem(i, { href })}
                                />
                            </div>
                        )}
                        <ImageField
                            value={item.image}
                            media={media}
                            fallback={card?.image}
                            onChange={(image) => setItem(i, { image })}
                        />
                        {section.layout === 'tabs' &&
                            section.groups.length > 0 && (
                                <ChoiceDropdown
                                    label="Display in tab"
                                    value={item.group || section.groups[0]}
                                    options={section.groups.map((g) => ({
                                        value: g,
                                        label: g,
                                    }))}
                                    onChange={(group) => setItem(i, { group })}
                                />
                            )}
                    </div>
                );
            })}
            {source === 'editorial' && (
                <button
                    type="button"
                    className="cms-button"
                    onClick={() =>
                        set({
                            items: [
                                ...section.items,
                                { label: '', detail: '' },
                            ],
                        })
                    }
                >
                    Add item
                </button>
            )}
        </section>
    );
    return (
        <>
            <div className="cms-toolbar">
                <div>
                    <button
                        type="button"
                        className="cms-link"
                        onClick={onCancel}
                    >
                        ← Homepage
                    </button>
                    <h1>{isNew ? 'Add section' : 'Edit section'}</h1>
                </div>
                <div className="cms-actions">
                    <button className="cms-button" onClick={onCancel}>
                        Cancel
                    </button>
                    <button
                        className="cms-primary"
                        disabled={!section.name.trim()}
                        onClick={onApply}
                    >
                        {isNew ? 'Add to homepage' : 'Apply changes'}
                    </button>
                </div>
            </div>
            <div className="cms-editor">
                <div className="cms-form">
                    {defaultSource && itemPanel}
                    <section className="cms-panel">
                        <h2>Section</h2>
                        <TextField
                            label="Section name"
                            value={section.name}
                            maxLength={120}
                            onChange={(name) => set({ name })}
                        />
                        <label
                            htmlFor="section-background"
                            className="cms-field"
                        >
                            <span>Background</span>
                        </label>
                        <div className="cms-color">
                            <span
                                aria-hidden="true"
                                style={{
                                    background:
                                        section.background === 'original'
                                            ? 'var(--surface)'
                                            : section.background,
                                }}
                            />
                            <ChoiceDropdown
                                id="section-background"
                                label="Section background"
                                value={section.background}
                                options={choicesFromLabels(palette)}
                                onChange={(background) => set({ background })}
                            />
                        </div>
                        {(hasOverlaidLabels || hasProductGrid) && (
                            <div className="cms-field">
                                <label htmlFor="tile-background">
                                    Tile image background
                                </label>
                                <ChoiceDropdown
                                    id="tile-background"
                                    label="Tile image background"
                                    value={
                                        section.tileBackground
                                            ? 'pastel'
                                            : 'none'
                                    }
                                    options={choicesFromLabels({
                                        none: 'None',
                                        pastel: 'Preset pastels',
                                    })}
                                    onChange={(value) =>
                                        set({
                                            tileBackground: value === 'pastel',
                                        })
                                    }
                                />
                            </div>
                        )}
                        {hasOverlaidLabels && (
                            <div className="cms-field">
                                <label htmlFor="tile-label-style">
                                    Image label style
                                </label>
                                <ChoiceDropdown
                                    id="tile-label-style"
                                    label="Image label style"
                                    value={
                                        section.frostedLabels === false
                                            ? 'plain'
                                            : 'frosted'
                                    }
                                    options={choicesFromLabels({
                                        frosted: 'Frosted glass pill',
                                        plain: 'Plain text',
                                    })}
                                    onChange={(value) =>
                                        set({
                                            frostedLabels: value === 'frosted',
                                        })
                                    }
                                />
                            </div>
                        )}
                    </section>
                    <section className="cms-panel">
                        <h2>Content</h2>
                        <p className="cms-hint">
                            Use line breaks and *italics* in headings.
                        </p>
                        {Object.entries(section.fields).map(([key, value]) =>
                            key === 'image' ? (
                                <ImageField
                                    key={key}
                                    value={value}
                                    fallback={
                                        displayItem(
                                            section,
                                            section.items[0] || {},
                                            records,
                                        )?.image
                                    }
                                    media={media}
                                    onChange={(v) => setField(key, v)}
                                />
                            ) : (
                                <TextField
                                    key={key}
                                    label={fieldNames[key] || key}
                                    value={value || ''}
                                    maxLength={3000}
                                    multiline={/title|description|text|message|note/i.test(
                                        key,
                                    )}
                                    onChange={(v) => setField(key, v)}
                                />
                            ),
                        )}
                    </section>
                    {section.layout === 'tabs' && (
                        <section className="cms-panel">
                            <h2>Tabs</h2>
                            {section.groups.map((g, i) => (
                                <div className="cms-item-head" key={i}>
                                    <input
                                        className="cms-input"
                                        aria-label={'Tab ' + (i + 1) + ' label'}
                                        defaultValue={g}
                                        key={g}
                                        maxLength={100}
                                        onBlur={(e) => {
                                            const next = e.target.value.trim();
                                            if (
                                                !next ||
                                                section.groups.includes(next)
                                            ) {
                                                e.target.value = g;
                                                return;
                                            }
                                            set({
                                                groups: section.groups.map(
                                                    (v) => (v === g ? next : v),
                                                ),
                                                items: section.items.map(
                                                    (item) =>
                                                        item.group === g
                                                            ? {
                                                                  ...item,
                                                                  group: next,
                                                              }
                                                            : item,
                                                ),
                                            });
                                        }}
                                    />
                                    <RowActions
                                        name={g}
                                        index={i}
                                        count={section.groups.length}
                                        onMove={(j) =>
                                            set({
                                                groups: moved(
                                                    section.groups,
                                                    i,
                                                    j,
                                                ),
                                            })
                                        }
                                        onRemove={() =>
                                            set({
                                                groups: section.groups.filter(
                                                    (v) => v !== g,
                                                ),
                                                items: section.items.map(
                                                    (item) =>
                                                        item.group === g
                                                            ? {
                                                                  ...item,
                                                                  group: '',
                                                              }
                                                            : item,
                                                ),
                                            })
                                        }
                                    />
                                </div>
                            ))}
                            <div className="cms-item-head">
                                <input
                                    aria-label="New tab name"
                                    placeholder="New tab name"
                                    maxLength={100}
                                    className="cms-input"
                                    value={newTab}
                                    onChange={(e) => setNewTab(e.target.value)}
                                />
                                <button
                                    className="cms-button"
                                    disabled={
                                        !newTab.trim() ||
                                        section.groups.includes(newTab.trim())
                                    }
                                    onClick={() => {
                                        set({
                                            groups: [
                                                ...section.groups,
                                                newTab.trim(),
                                            ],
                                        });
                                        setNewTab('');
                                    }}
                                >
                                    Add tab
                                </button>
                            </div>
                        </section>
                    )}
                    {!defaultSource && itemPanel}
                </div>
                <aside className="cms-panel cms-preview-panel">
                    <h2>Section preview</h2>
                    <BlockPreview section={preview} records={records} />
                </aside>
            </div>
        </>
    );
}
