import { BilingualTextPair } from '@/components/admin/bilingual-text-field';
import { DestinationField } from '@/components/admin/mega-menu-fields';
import { PageManagementTabs } from '@/components/admin/page-management-tabs';
import { PagePreview } from '@/components/admin/page-preview';
import { RangeShowcaseEditor } from '@/components/admin/range-showcase-editor';
import { ChoiceDropdown, type Choice } from '@/components/choice-dropdown';
import { moved } from '@/components/homepage/section-editor';
import {
    defaultPages,
    pageDefinitions,
    shopFilterLabels,
    type HomeSection,
    type HomeSettings,
    type NavigationSettings,
    type PageKey,
    type PageSectionCopy,
    type PageSettings,
    type ScopeCopy,
    type SectionText,
    type ShopFilter,
    type ShopSettings,
} from '@/data/page-management';
import { initialRangeSlide, rangeMedia } from '@/data/range-showcase';
import { Head, router } from '@inertiajs/react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

type Props = {
    revision: number;
    fields: PageSectionCopy[];
    productLabels?: Record<string, string>;
    wholesaleLabels?: Record<string, string>;
    defaultProducts?: Record<string, number[]>;
    collections?: Choice[];
    showcaseUploadLimits?: { files: number; fileBytes: number; postBytes: number };
} & {
    [Page in PageKey]: { page: Page; settings: PageSettings[Page] };
}[PageKey];

const titles: Record<PageKey, string> = {
    home: 'Home page',
    navigation: 'Navbar',
    shop: 'Shop All',
};
const liveUrls: Record<PageKey, string> = {
    home: '/',
    navigation: '/',
    shop: '/products',
};
const emptyCopy: SectionText = {};

function OrderedRow({
    label,
    index,
    count,
    move,
    remove,
    children,
}: {
    label: string;
    index: number;
    count: number;
    move: (index: number) => void;
    remove?: () => void;
    children?: ReactNode;
}) {
    return (
        <li className="border-admin-line flex min-w-0 items-center justify-between gap-2 border-b py-1.5 last:border-0">
            {children ?? (
                <span className="min-w-0 text-sm font-medium break-words">
                    {label}
                </span>
            )}
            <div className="cms-row-actions shrink-0">
                <button
                    type="button"
                    aria-label={'Move ' + label + ' up'}
                    disabled={index === 0}
                    onClick={() => move(index - 1)}
                >
                    <ArrowUp aria-hidden="true" />
                </button>
                <button
                    type="button"
                    aria-label={'Move ' + label + ' down'}
                    disabled={index >= count - 1}
                    onClick={() => move(index + 1)}
                >
                    <ArrowDown aria-hidden="true" />
                </button>
                {remove && (
                    <button
                        type="button"
                        aria-label={'Remove ' + label}
                        onClick={remove}
                    >
                        <Trash2 aria-hidden="true" />
                    </button>
                )}
            </div>
        </li>
    );
}

function Toggle({
    checked,
    change,
    children,
}: {
    checked: boolean;
    change: (checked: boolean) => void;
    children: ReactNode;
}) {
    return (
        <label className="text-admin-ink inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input
                type="checkbox"
                checked={checked}
                onChange={(event) => change(event.target.checked)}
                className="accent-admin-accent size-4 cursor-pointer"
            />
            {children}
        </label>
    );
}

const heroFeatured = new Set([
    'Confectionery',
    'By Meridian',
    'UAE · Export',
    'Sweets & snacks for retailers and distributors.',
    'UAE & export',
    'Wholesale',
    'Enquiries',
    'Scroll',
]);
const copyLabels: Record<string, Record<string, string>> = {
    hero: {
        Confectionery: 'Opening label',
        'By Meridian': 'Brand line',
        'UAE · Export': 'Market label',
        'Sweets & snacks for retailers and distributors.': 'Tagline',
        'UAE & export': 'Wholesale link caption',
        Wholesale: 'Wholesale link heading',
        Enquiries: 'Wholesale link subtitle',
        Scroll: 'Scroll prompt',
    },
    'wholesale-preview': {
        Wholesale: 'Section heading',
        'Build Your Wholesale Quote': 'Quote button',
    },
    about: {
        'A taste of Russia': 'Heading line 1',
        'in the UAE': 'Heading line 2',
        'View the catalogue': 'Catalogue button',
    },
    'wholesale-story': {
        'Sweets for your shelves': 'Section heading',
        'Browse wholesale catalogue': 'Catalogue button',
    },
};

function CopyFields({
    scope,
    fields,
    copy,
    change,
}: {
    scope: string;
    fields: PageSectionCopy[];
    copy: SectionText;
    change: (next: SectionText) => void;
}) {
    const entries = fields
        .filter(
            (field) =>
                field.sections[scope] &&
                !(
                    scope === 'shop' && field.source === defaultPages.shop.title
                ) &&
                !(
                    scope === 'products' &&
                    [
                        'Milk candies',
                        'Chocolate & snacks',
                        'Fruit jellies',
                    ].includes(field.source)
                ),
        )
        .sort((a, b) => a.sections[scope].order - b.sections[scope].order);
    const advanced = (entry: PageSectionCopy) =>
        entry.sections[scope].field === 'Accessibility label' ||
        (scope === 'hero' && !heroFeatured.has(entry.source));
    const render = (entry: PageSectionCopy) => {
        const current = copy[entry.key] ?? {
            en: entry.english,
            ar: entry.arabic,
        };
        const field = entry.sections[scope].field;
        const peers = entries.filter(
            (item) =>
                item.sections[scope].field === field &&
                advanced(item) === advanced(entry),
        );
        const index = peers.indexOf(entry);
        const label =
            copyLabels[scope]?.[entry.source] ??
            (peers.length > 1 ? field + ' ' + (index + 1) : field);
        function update(language: 'en' | 'ar', value: string) {
            const next = {
                ...copy,
                [entry.key]: { ...current, [language]: value },
            };
            if (
                next[entry.key].en === entry.english &&
                next[entry.key].ar === entry.arabic
            )
                delete next[entry.key];
            change(next);
        }
        return (
            <BilingualTextPair
                key={entry.key}
                multiline={entry.source.length > 70 || field === 'Paragraph'}
                hint={entry.source !== current.en ? entry.source : undefined}
                english={{
                    name: entry.key + '_en',
                    label,
                    value: current.en,
                    maxLength: 2000,
                    onChange: (value) => update('en', value),
                }}
                arabic={{
                    name: entry.key + '_ar',
                    label,
                    value: current.ar,
                    maxLength: 2000,
                    onChange: (value) => update('ar', value),
                }}
            />
        );
    };
    const extra = entries.filter(advanced);
    return (
        <div className="space-y-4">
            {entries.filter((entry) => !advanced(entry)).map(render)}
            {extra.length > 0 && (
                <details className="border-admin-line border-t pt-2">
                    <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold">
                        Other text and accessibility labels
                    </summary>
                    <div className="space-y-4 pt-2">{extra.map(render)}</div>
                </details>
            )}
        </div>
    );
}

function ProductPicker({
    section,
    names,
    defaults,
    updateNames,
    change,
}: {
    section: HomeSection;
    names: Record<string, string>;
    defaults: number[];
    updateNames: (choice: Choice) => void;
    change: (section: HomeSection) => void;
}) {
    const ids = section.productIds;
    return (
        <section
            className="border-admin-line space-y-2 border-y py-3"
            aria-label="Products to show"
        >
            <h3 className="text-sm font-semibold">Products to show</h3>
            {section.type !== 'range' && !section.id.startsWith('products-') && (
                <Toggle
                    checked={ids === null}
                    change={(automatic) =>
                        change({
                            ...section,
                            productIds: automatic ? null : defaults,
                        })
                    }
                >
                    Use the default products
                </Toggle>
            )}
            {ids === null ? (
                <p className="text-admin-muted text-sm">
                    Turn off the default selection to choose products and change
                    their order.
                </p>
            ) : (
                <>
                    {ids.length > 0 ? (
                        <ol aria-label="Selected products">
                            {ids.map((id, index) => (
                                <OrderedRow
                                    key={id}
                                    label={names[id] ?? 'Product ' + id}
                                    index={index}
                                    count={ids.length}
                                    move={(to) =>
                                        change({
                                            ...section,
                                            productIds: moved(ids, index, to),
                                        })
                                    }
                                    remove={() =>
                                        change({
                                            ...section,
                                            productIds: ids.filter(
                                                (item) => item !== id,
                                            ),
                                        })
                                    }
                                />
                            ))}
                        </ol>
                    ) : (
                        <p className="text-admin-muted text-sm">
                            Choose the products you want customers to see.
                        </p>
                    )}
                    <ChoiceDropdown
                        label="Add a product"
                        source={
                            section.type === 'wholesale-preview'
                                ? '/admin/options/wholesale-products'
                                : '/admin/options/products'
                        }
                        value=""
                        className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                        disabled={ids.length >= 24}
                        onChange={(value, choice) => {
                            const id = Number(value);
                            if (
                                !Number.isInteger(id) ||
                                id < 1 ||
                                ids.includes(id)
                            )
                                return;
                            if (choice) updateNames(choice);
                            change({ ...section, productIds: [...ids, id] });
                        }}
                    />
                </>
            )}
        </section>
    );
}

function HomeEditor({
    settings,
    change,
    focus,
    setFocus,
    fields,
    names,
    updateNames,
    wholesaleNames,
    updateWholesaleNames,
    defaults,
    rangeSlide,
    setRangeSlide,
    rangeFiles,
    uploadRangeImage,
}: {
    settings: HomeSettings;
    change: (next: HomeSettings) => void;
    focus: string | undefined;
    setFocus: (id?: string) => void;
    fields: PageSectionCopy[];
    names: Record<string, string>;
    updateNames: (choice: Choice) => void;
    defaults: Record<string, number[]>;
    wholesaleNames: Record<string, string>;
    updateWholesaleNames: (choice: Choice) => void;
    rangeSlide: string;
    setRangeSlide: (code: string) => void;
    rangeFiles: Record<string, File>;
    uploadRangeImage: (file: File) => string | undefined;
}) {
    const section = [...settings.sections, ...settings.fixed].find(
        ({ id }) => id === focus,
    );
    const definition = [
        ...pageDefinitions.sections,
        ...pageDefinitions.fixedSections,
    ].find(({ id }) => id === section?.id);
    const label = (value: HomeSection) =>
        value.title ||
        pageDefinitions.sections.find(({ id }) => id === value.id)?.label ||
        'Product section';
    const update = (next: HomeSection) => {
        const replace = (items: HomeSection[]) =>
            items.map((item) => (item.id === next.id ? next : item));
        change({
            sections: replace(settings.sections),
            fixed: replace(settings.fixed),
        });
    };
    return (
        <>
            <section
                className="cms-panel space-y-3"
                aria-label="Homepage sections"
            >
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2>Sections</h2>
                    <button
                        type="button"
                        className="cms-button"
                        onClick={() => {
                            const id = 'products-' + crypto.randomUUID();
                            change({
                                ...settings,
                                sections: [
                                    ...settings.sections,
                                    {
                                        id,
                                        type: 'products',
                                        visible: true,
                                        title: 'Featured products',
                                        titleAr: '',
                                        productIds: [],
                                        copy: {},
                                    },
                                ],
                            });
                            setFocus(id);
                        }}
                        disabled={settings.sections.length >= 30}
                    >
                        <Plus aria-hidden="true" size={16} /> Add product
                        section
                    </button>
                </div>
                <ChoiceDropdown
                    label="Edit section"
                    value={focus ?? 'overview'}
                    searchable={false}
                    className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                    options={[
                        { value: 'overview', label: 'Page overview' },
                        ...settings.sections.map((item) => ({
                            value: item.id,
                            label:
                                label(item) + (item.visible ? '' : ' (hidden)'),
                        })),
                        ...settings.fixed.map((item) => ({
                            value: item.id,
                            label:
                                pageDefinitions.fixedSections.find(
                                    ({ id }) => id === item.id,
                                )?.label ?? item.id,
                        })),
                    ]}
                    onChange={(id) =>
                        setFocus(id === 'overview' ? undefined : id)
                    }
                />
                <details
                    className="border-admin-line border-t pt-1"
                    open={focus === undefined ? true : undefined}
                >
                    <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold">
                        Reorder sections
                    </summary>
                    <ol
                        className="max-h-72 overflow-auto"
                        aria-label="Homepage section order"
                    >
                        {settings.sections.map((item, index) => (
                            <OrderedRow
                                key={item.id}
                                label={label(item)}
                                index={index}
                                count={settings.sections.length}
                                move={(to) =>
                                    change({
                                        ...settings,
                                        sections: moved(
                                            settings.sections,
                                            index,
                                            to,
                                        ),
                                    })
                                }
                            >
                                <button
                                    type="button"
                                    aria-pressed={focus === item.id}
                                    onClick={() => setFocus(item.id)}
                                    className="hover:bg-admin-ink/10 min-h-10 min-w-0 truncate rounded-lg px-2 text-start text-sm"
                                >
                                    {label(item)}
                                    {!item.visible && ' (hidden)'}
                                </button>
                            </OrderedRow>
                        ))}
                    </ol>
                </details>
            </section>
            {section && (
                <section
                    className="cms-panel space-y-4"
                    aria-label="Section editor"
                >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                            <h2>{definition?.label ?? 'Product section'}</h2>
                            <p className="cms-hint mt-1">
                                {definition?.hint ??
                                    'A row of products using the storefront’s product card template.'}
                            </p>
                        </div>
                        {section.id.startsWith('products-') && (
                            <button
                                type="button"
                                className="cms-button text-admin-danger"
                                onClick={() => {
                                    change({
                                        ...settings,
                                        sections: settings.sections.filter(
                                            ({ id }) => id !== section.id,
                                        ),
                                    });
                                    setFocus(undefined);
                                }}
                            >
                                Remove section
                            </button>
                        )}
                    </div>
                    <Toggle
                        checked={section.visible}
                        change={(visible) => update({ ...section, visible })}
                    >
                        Show on storefront
                    </Toggle>
                    {section.type === 'range' && (
                        <div className="range-editor-field">
                            <label htmlFor="range-layout">Showcase layout</label>
                            <ChoiceDropdown
                                id="range-layout"
                                label="Showcase layout"
                                value={section.productIds === null ? 'slides' : 'products'}
                                options={[
                                    { value: 'slides', label: 'Animated slides' },
                                    { value: 'products', label: 'Product row' },
                                ]}
                                searchable={false}
                                className="admin-glass-input min-h-11 rounded-xl px-3 text-sm"
                                onChange={(mode) => update({ ...section, productIds: mode === 'slides' ? null : defaults.range ?? [] })}
                            />
                        </div>
                    )}
                    {section.type === 'range' && section.productIds === null ? (
                        <RangeShowcaseEditor
                            section={section}
                            code={rangeSlide}
                            setCode={setRangeSlide}
                            fields={fields}
                            change={update}
                            upload={uploadRangeImage}
                            files={rangeFiles}
                        />
                    ) : ['products', 'range', 'wholesale-preview'].includes(section.type) && (
                        <>
                                <BilingualTextPair
                                    english={{
                                        name: 'section-title',
                                        label:
                                            section.type === 'wholesale-preview'
                                                ? 'Wholesale preview heading'
                                                : 'Section title',
                                        value: section.title,
                                        maxLength: 200,
                                        onChange: (title) =>
                                            update({ ...section, title }),
                                    }}
                                    arabic={{
                                        name: 'section-title-ar',
                                        label:
                                            section.type === 'wholesale-preview'
                                                ? 'Wholesale preview heading'
                                                : 'Section title',
                                        value: section.titleAr,
                                        maxLength: 200,
                                        onChange: (titleAr) =>
                                            update({ ...section, titleAr }),
                                    }}
                                />
                            <ProductPicker
                                section={section}
                                names={
                                    section.type === 'wholesale-preview'
                                        ? wholesaleNames
                                        : names
                                }
                                defaults={defaults[section.id] ?? []}
                                updateNames={
                                    section.type === 'wholesale-preview'
                                        ? updateWholesaleNames
                                        : updateNames
                                }
                                change={update}
                            />
                        </>
                    )}
                    {section.type !== 'range' && <CopyFields
                        scope={section.type}
                        fields={fields}
                        copy={section.copy}
                        change={(copy) => update({ ...section, copy })}
                    />}
                </section>
            )}
        </>
    );
}

function ShopEditor({
    settings,
    change,
    collections,
    fields,
}: {
    settings: ShopSettings;
    change: (value: ShopSettings) => void;
    collections: Choice[];
    fields: PageSectionCopy[];
}) {
    const selected = settings.collections;
    return (
        <>
            <section className="cms-panel space-y-3">
                <h2>Page title</h2>
                <BilingualTextPair
                    required
                    english={{
                        name: 'shop-title',
                        label: 'Title',
                        value: settings.title,
                        maxLength: 200,
                        onChange: (title) => change({ ...settings, title }),
                    }}
                    arabic={{
                        name: 'shop-title-ar',
                        label: 'Title',
                        value: settings.titleAr,
                        maxLength: 200,
                        onChange: (titleAr) => change({ ...settings, titleAr }),
                    }}
                />
            </section>
            <section className="cms-panel space-y-3">
                <h2>Collections</h2>
                <p className="cms-hint">
                    Collections appear as shortcuts above the product list.
                </p>
                <Toggle
                    checked={selected === null}
                    change={(automatic) =>
                        change({
                            ...settings,
                            collections: automatic ? null : [],
                        })
                    }
                >
                    Show all published collections
                </Toggle>
                {selected !== null && (
                    <>
                        {selected.length > 0 ? (
                            <ol aria-label="Displayed collections">
                                {selected.map((id, index) => (
                                    <OrderedRow
                                        key={id}
                                        label={
                                            collections.find(
                                                ({ value }) => value === id,
                                            )?.label ?? id
                                        }
                                        index={index}
                                        count={selected.length}
                                        move={(to) =>
                                            change({
                                                ...settings,
                                                collections: moved(
                                                    selected,
                                                    index,
                                                    to,
                                                ),
                                            })
                                        }
                                        remove={() =>
                                            change({
                                                ...settings,
                                                collections: selected.filter(
                                                    (item) => item !== id,
                                                ),
                                            })
                                        }
                                    />
                                ))}
                            </ol>
                        ) : (
                            <p className="text-admin-muted text-sm">
                                No collection shortcuts will appear.
                            </p>
                        )}
                        <ChoiceDropdown
                            label="Add a collection"
                            value=""
                            options={collections.filter(
                                ({ value }) => !selected.includes(value),
                            )}
                            className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                            disabled={
                                selected.length >= 50 ||
                                !collections.some(
                                    ({ value }) => !selected.includes(value),
                                )
                            }
                            onChange={(id) =>
                                change({
                                    ...settings,
                                    collections: [...selected, id],
                                })
                            }
                        />
                    </>
                )}
            </section>
            <section className="cms-panel space-y-3">
                <h2>Product filters</h2>
                <p className="cms-hint">
                    Choose which controls shoppers see and the order they appear
                    in.
                </p>
                <ol aria-label="Product filter order">
                    {settings.filters.map((filter, index) => (
                        <OrderedRow
                            key={filter}
                            label={shopFilterLabels[filter]}
                            index={index}
                            count={settings.filters.length}
                            move={(to) =>
                                change({
                                    ...settings,
                                    filters: moved(settings.filters, index, to),
                                })
                            }
                        >
                            <Toggle
                                checked
                                change={() =>
                                    change({
                                        ...settings,
                                        filters: settings.filters.filter(
                                            (item) => item !== filter,
                                        ),
                                    })
                                }
                            >
                                {shopFilterLabels[filter]}
                            </Toggle>
                        </OrderedRow>
                    ))}
                </ol>
                <div className="flex flex-wrap gap-x-4">
                    {(Object.keys(shopFilterLabels) as ShopFilter[])
                        .filter((filter) => !settings.filters.includes(filter))
                        .map((filter) => (
                            <Toggle
                                key={filter}
                                checked={false}
                                change={() =>
                                    change({
                                        ...settings,
                                        filters: [...settings.filters, filter],
                                    })
                                }
                            >
                                {shopFilterLabels[filter]}
                            </Toggle>
                        ))}
                </div>
                <details className="border-admin-line border-t pt-2">
                    <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold">
                        Shop labels and messages
                    </summary>
                    <CopyFields
                        scope="shop"
                        fields={fields}
                        copy={settings.copy}
                        change={(copy) => change({ ...settings, copy })}
                    />
                </details>
            </section>
        </>
    );
}

function NavbarEditor({
    settings,
    change,
    fields,
}: {
    settings: NavigationSettings;
    change: (value: NavigationSettings) => void;
    fields: PageSectionCopy[];
}) {
    const links = settings.links;
    return (
        <section className="cms-panel space-y-4">
            <div>
                <h2>Primary links</h2>
                <p className="cms-hint mt-1">
                    These links appear before the mega menu. They share the
                    navbar with country and language controls.
                </p>
            </div>
            <Toggle
                checked={links !== null}
                change={(custom) =>
                    change({
                        ...settings,
                        links: custom ? pageDefinitions.defaultLinks : null,
                    })
                }
            >
                Customize primary links
            </Toggle>
            {links !== null && (
                <>
                    <ol className="space-y-4" aria-label="Navbar links">
                        {links.map((link, index) => {
                            const label = link.label || 'Link ' + (index + 1);
                            const update = (values: Partial<typeof link>) =>
                                change({
                                    ...settings,
                                    links: links.map((item) =>
                                        item.id === link.id
                                            ? { ...item, ...values }
                                            : item,
                                    ),
                                });
                            return (
                                <li
                                    key={link.id}
                                    className="border-admin-line space-y-3 rounded-xl border p-3"
                                >
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-sm font-semibold">
                                            {label}
                                        </h3>
                                        <div className="cms-row-actions">
                                            <button
                                                type="button"
                                                aria-label={
                                                    'Move ' + label + ' up'
                                                }
                                                disabled={index === 0}
                                                onClick={() =>
                                                    change({
                                                        ...settings,
                                                        links: moved(
                                                            links,
                                                            index,
                                                            index - 1,
                                                        ),
                                                    })
                                                }
                                            >
                                                <ArrowUp aria-hidden="true" />
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={
                                                    'Move ' + label + ' down'
                                                }
                                                disabled={
                                                    index === links.length - 1
                                                }
                                                onClick={() =>
                                                    change({
                                                        ...settings,
                                                        links: moved(
                                                            links,
                                                            index,
                                                            index + 1,
                                                        ),
                                                    })
                                                }
                                            >
                                                <ArrowDown aria-hidden="true" />
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={'Remove ' + label}
                                                onClick={() =>
                                                    change({
                                                        ...settings,
                                                        links: links.filter(
                                                            ({ id }) =>
                                                                id !== link.id,
                                                        ),
                                                    })
                                                }
                                            >
                                                <Trash2 aria-hidden="true" />
                                            </button>
                                        </div>
                                    </div>
                                    <BilingualTextPair
                                        required
                                        english={{
                                            name: link.id + '-label',
                                            label: 'Link label',
                                            value: link.label,
                                            maxLength: 120,
                                            onChange: (label) =>
                                                update({ label }),
                                        }}
                                        arabic={{
                                            name: link.id + '-labelAr',
                                            label: 'Link label',
                                            value: link.labelAr,
                                            maxLength: 120,
                                            onChange: (labelAr) =>
                                                update({ labelAr }),
                                        }}
                                    />
                                    <DestinationField
                                        value={link.href}
                                        onChange={(href) => update({ href })}
                                        onPick={({ label, href }) =>
                                            update({ href, label: link.label || label })
                                        }
                                    />
                                </li>
                            );
                        })}
                    </ol>
                    <button
                        type="button"
                        className="cms-button"
                        disabled={links.length >= 10}
                        onClick={() =>
                            change({
                                ...settings,
                                links: [
                                    ...links,
                                    {
                                        id: crypto.randomUUID(),
                                        label: '',
                                        labelAr: '',
                                        href: '',
                                    },
                                ],
                            })
                        }
                    >
                        <Plus size={16} aria-hidden="true" /> Add link
                    </button>
                </>
            )}
            <details className="border-admin-line border-t pt-2">
                <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold">
                    Built-in navigation text
                </summary>
                <CopyFields
                    scope="navigation"
                    fields={fields}
                    copy={settings.copy}
                    change={(copy) => change({ ...settings, copy })}
                />
            </details>
        </section>
    );
}

function buildPreviewCopy(
    settings: PageSettings[PageKey],
    page: PageKey,
    fields: PageSectionCopy[],
): { en: ScopeCopy; ar: ScopeCopy } {
    const sources = new Map(fields.map((field) => [field.key, field.source]));
    const scopes =
        'sections' in settings
            ? [...settings.sections, ...settings.fixed]
            : [{ id: page, copy: settings.copy }];
    const result: { en: ScopeCopy; ar: ScopeCopy } = { en: {}, ar: {} };
    for (const { id, copy } of scopes) {
        result.en[id] = {};
        result.ar[id] = {};
        for (const [key, value] of Object.entries(copy ?? emptyCopy)) {
            const source = sources.get(key);
            if (!source) continue;
            result.en[id][source] = value.en || source;
            result.ar[id][source] = value.ar || value.en || source;
        }
    }
    return result;
}

export default function PageManagement(props: Props) {
    return <Editor key={props.page} {...props} />;
}

function Editor({
    page,
    settings,
    revision,
    fields,
    productLabels,
    wholesaleLabels,
    defaultProducts,
    collections,
    showcaseUploadLimits,
}: Props) {
    const [draft, setDraft] = useState<PageSettings[PageKey]>(settings);
    const [focus, setFocus] = useState<string | undefined>(
        page === 'home' ? 'hero' : undefined,
    );
    const [names, setNames] = useState(productLabels ?? {});
    const [wholesaleNames, setWholesaleNames] = useState(wholesaleLabels ?? {});
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState('');
    const [errors, setErrors] = useState<string[]>([]);
    const [rangeSlide, setRangeSlide] = useState(initialRangeSlide);
    const rangeUploads = useRef<Record<string, { file: File; url: string }>>({});
    const dirty = JSON.stringify(settings) !== JSON.stringify(draft);
    const previewSettings =
        'sections' in draft && focus
            ? {
                  sections: draft.sections.map((section) =>
                      section.id === focus
                          ? {
                                ...section,
                                visible: true,
                                showcase: section.showcase && rangeMedia(section.showcase, (value) =>
                                    value.startsWith('upload:') ? rangeUploads.current[value]?.url : value,
                                ),
                            }
                          : section.id === 'range' && section.showcase
                            ? { ...section, showcase: rangeMedia(section.showcase, (value) =>
                                  value.startsWith('upload:') ? rangeUploads.current[value]?.url : value,
                              ) }
                            : section,
                  ),
                  fixed: draft.fixed.map((section) =>
                      section.id === focus
                          ? { ...section, visible: true }
                          : section,
                  ),
              }
            : draft;
    const previews = buildPreviewCopy(draft, page, fields);

    useEffect(() => () => {
        for (const { url } of Object.values(rangeUploads.current)) URL.revokeObjectURL(url);
    }, []);

    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        const remove = router.on('before', (event) => {
            if (
                event.detail.visit.method === 'get' &&
                event.detail.visit.url.pathname !== window.location.pathname
            ) {
                return window.confirm(
                    'Leave this page and discard your unpublished changes?',
                );
            }
        });
        window.addEventListener('beforeunload', warn);
        return () => {
            remove();
            window.removeEventListener('beforeunload', warn);
        };
    }, [dirty]);

    function change(next: typeof draft) {
        const used = new Set<string>();
        const showcase = 'sections' in next && next.sections.find(({ id }) => id === 'range')?.showcase;
        if (showcase) rangeMedia(showcase, (value) => {
            used.add(value);
            return value;
        });
        for (const [id, { url }] of Object.entries(rangeUploads.current)) {
            if (used.has(id)) continue;
            URL.revokeObjectURL(url);
            delete rangeUploads.current[id];
        }
        setDraft(next);
        setNotice('');
        setErrors([]);
    }

    function uploadRangeImage(file: File) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            setErrors(['Choose a JPEG, PNG or WebP image.']);
            return;
        }
        if (showcaseUploadLimits && file.size > showcaseUploadLimits.fileBytes) {
            setErrors(['Choose an image under 2 MB.']);
            return;
        }
        const id = 'upload:' + crypto.randomUUID();
        rangeUploads.current[id] = { file, url: URL.createObjectURL(file) };
        return id;
    }

    return (
        <form
            className="cms-admin space-y-4"
            onSubmit={(event) => {
                event.preventDefault();
                if (!dirty || saving) return;
                const pending = Object.entries(rangeUploads.current);
                const content = JSON.stringify(draft);
                if (showcaseUploadLimits && pending.length > 0 && (
                    pending.length > showcaseUploadLimits.files ||
                    (showcaseUploadLimits.postBytes > 0 &&
                     pending.reduce((bytes, [, { file }]) => bytes + file.size + 1024, new Blob([content]).size) >= showcaseUploadLimits.postBytes)
                )) {
                    setErrors(['These image files exceed the publish upload limit. Replace them with smaller files or publish fewer images at a time.']);
                    return;
                }
                setSaving(true);
                setErrors([]);
                router.visit(
                    '/admin/page-management/' + page,
                    {
                        method: pending.length ? 'post' : 'put',
                        data: pending.length
                            ? { _method: 'put', content, revision, uploads: Object.fromEntries(pending.map(([id, { file }]) => [id.slice(7), file])) }
                            : { settings: draft, revision },
                        forceFormData: pending.length > 0,
                        preserveState: true,
                        preserveScroll: true,
                        onError: (messages) =>
                            setErrors(
                                Object.values(messages).flat().map(String),
                            ),
                        onSuccess: ({ props }) => {
                            change((props as unknown as Props).settings);
                            setNotice('Page changes published.');
                        },
                        onHttpException: () => {
                            setErrors(['The page could not be published. Reduce the image sizes or try again.']);
                            return false;
                        },
                        onNetworkError: () => {
                            setErrors(['The connection was interrupted. Your draft is still here. Try publishing again.']);
                            return false;
                        },
                        onFinish: () => setSaving(false),
                    },
                );
            }}
        >
            <Head title={titles[page] + ' settings'} />
            <header className="cms-toolbar">
                <div>
                    <h1>{titles[page]}</h1>
                    <p className="cms-hint mt-1">
                        {page === 'home'
                            ? 'Choose what appears on the homepage and in what order.'
                            : page === 'shop'
                              ? 'Manage the title, collection shortcuts and filters on the catalogue page.'
                              : 'Edit the links customers see in the shared navbar.'}
                    </p>
                </div>
                <div className="cms-actions">
                    <a href="#page-preview" className="cms-button xl:hidden">
                        Preview draft
                    </a>
                    <a
                        href={liveUrls[page]}
                        target="_blank"
                        rel="noreferrer"
                        className="cms-button"
                    >
                        View live page
                    </a>
                    {dirty && (
                        <button
                            type="button"
                            className="cms-button"
                            disabled={saving}
                            onClick={() => {
                                change(settings);
                                if (
                                    'sections' in settings &&
                                    ![
                                        ...settings.sections,
                                        ...settings.fixed,
                                    ].some(({ id }) => id === focus)
                                )
                                    setFocus(undefined);
                            }}
                        >
                            Reset changes
                        </button>
                    )}
                    <button
                        type="submit"
                        className="cms-primary"
                        disabled={!dirty || saving}
                    >
                        {saving ? 'Publishing…' : 'Publish changes'}
                    </button>
                </div>
            </header>
            <PageManagementTabs current={page} dirty={false} />
            {notice && (
                <p role="status" className="text-admin-positive text-sm">
                    {notice}
                </p>
            )}
            {errors.length > 0 && (
                <ul
                    role="alert"
                    className="cms-panel text-admin-danger text-sm"
                >
                    {errors.map((error) => (
                        <li key={error}>{error}</li>
                    ))}
                </ul>
            )}
            <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(22rem,0.9fr)_minmax(0,1.1fr)]">
                <fieldset disabled={saving} className="min-w-0 space-y-4">
                    {'sections' in draft && (
                        <HomeEditor
                            settings={draft}
                            change={change}
                            focus={focus}
                            setFocus={setFocus}
                            fields={fields}
                            names={names}
                            wholesaleNames={wholesaleNames}
                            defaults={defaultProducts ?? {}}
                            rangeSlide={rangeSlide}
                            setRangeSlide={setRangeSlide}
                            uploadRangeImage={uploadRangeImage}
                            rangeFiles={Object.fromEntries(Object.entries(rangeUploads.current).map(([id, { file }]) => [id, file]))}
                            updateWholesaleNames={({ value, label }) =>
                                setWholesaleNames((previous) => ({
                                    ...previous,
                                    [value]: label,
                                }))
                            }
                            updateNames={({ value, label }) =>
                                setNames((previous) => ({
                                    ...previous,
                                    [value]: label,
                                }))
                            }
                        />
                    )}
                    {'filters' in draft && (
                        <ShopEditor
                            settings={draft}
                            change={change}
                            collections={collections ?? []}
                            fields={fields}
                        />
                    )}
                    {'links' in draft && (
                        <NavbarEditor
                            settings={draft}
                            change={change}
                            fields={fields}
                        />
                    )}
                </fieldset>
                <PagePreview
                    draft={{
                        page,
                        settings: previewSettings,
                        focus,
                        rangeSlide: focus === 'range' ? rangeSlide : undefined,
                        sectionCopies: previews,
                    }}
                />
            </div>
        </form>
    );
}
