import { ArabicField } from '@/components/admin/arabic-field';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import {
    ChoiceDropdown,
    choicesFromLabels,
    type Choice,
} from '@/components/choice-dropdown';
import {
    moved,
    RowActions,
    TextField,
} from '@/components/homepage/section-editor';
import { catalogueSources } from '@/data/homepage';
import type {
    MegaMenuColumn,
    MegaMenuTab,
    MenuDestination,
} from '@/data/mega-menu';

export function menuEditorId() {
    return (
        globalThis.crypto?.randomUUID?.() ??
        Math.random().toString(36).slice(2) + Date.now().toString(36)
    );
}

const catalogueChoices = choicesFromLabels(catalogueSources);
const emptyDestination: MenuDestination = { label: '', href: '' };

export function DestinationField({
    value,
    onChange,
    onPick,
    label = 'Destination',
    placeholder = '/products',
}: {
    value: string;
    onChange: (href: string) => void;
    onPick: (choice: MenuDestination) => void;
    label?: string;
    placeholder?: string;
}) {
    const [source, setSource] =
        useState<keyof typeof catalogueSources>('categories');
    const [selected, setSelected] = useState<Choice>();

    return (
        <div className="min-w-0">
            <TextField
                label={label}
                value={value}
                onChange={onChange}
                maxLength={1000}
                placeholder={placeholder}
            />
            <details className="mt-1">
                <summary className="flex min-h-8 w-fit cursor-pointer items-center text-xs font-medium text-admin-accent-soft hover:underline">
                    Choose from catalogue
                </summary>
                <div className="grid gap-2 border-b border-admin-line pt-1 pb-3 sm:grid-cols-2">
                    <ChoiceDropdown
                        label="Catalogue source"
                        value={source}
                        options={catalogueChoices}
                        onChange={(next) => {
                            setSource(next as keyof typeof catalogueSources);
                            setSelected(undefined);
                        }}
                    />
                    <ChoiceDropdown
                        label={catalogueSources[source]}
                        value={selected?.value ?? ''}
                        selectedLabel={selected?.label}
                        placeholder="Choose a record"
                        source={`/admin/homepage/options/${source}`}
                        onChange={(_, choice) => {
                            const href = (
                                choice as
                                    | (Choice & { href?: string })
                                    | undefined
                            )?.href;
                            if (choice && href) {
                                setSelected(choice);
                                onPick({ label: choice.label, href });
                            }
                        }}
                    />
                </div>
            </details>
        </div>
    );
}

function MenuLinkFields({
    link,
    change,
}: {
    link: MenuDestination;
    change: (link: MenuDestination) => void;
}) {
    return (
        <div className="grid min-w-0 items-start gap-3 sm:grid-cols-2">
            <TextField
                label="Link label"
                value={link.label}
                onChange={(label) => change({ ...link, label })}
                maxLength={120}
            />
            <ArabicField label="Link label" value={link.labelAr} maxLength={120} onChange={(labelAr) => change({ ...link, labelAr })} />
            <DestinationField
                value={link.href}
                onChange={(href) => change({ ...link, href })}
                onPick={(choice) =>
                    change({ ...link, ...choice, label: link.label || choice.label })
                }
            />
        </div>
    );
}

function ColumnFields({
    column,
    change,
}: {
    column: MegaMenuColumn;
    change: (column: MegaMenuColumn) => void;
}) {
    function updateLinks(links: MegaMenuColumn['links']) {
        change({ ...column, links });
    }

    return (
        <>
            <TextField
                label="Column title"
                value={column.title}
                onChange={(title) => change({ ...column, title })}
                maxLength={120}
            />
            <ArabicField label="Column title" value={column.titleAr} maxLength={120} onChange={(titleAr) => change({ ...column, titleAr })} />
            <ul className="grid gap-3">
                {column.links.map((link, index) => (
                    <li
                        key={link.id}
                        className="min-w-0 border-t border-admin-line pt-2"
                    >
                        <div className="mb-2 flex justify-between gap-2">
                            <span className="self-center text-xs font-medium text-admin-muted">
                                Link {index + 1}
                            </span>
                            <RowActions
                                name={link.label || `link ${index + 1}`}
                                index={index}
                                count={column.links.length}
                                onMove={(to) =>
                                    updateLinks(moved(column.links, index, to))
                                }
                                onRemove={() =>
                                    updateLinks(
                                        column.links.filter(
                                            (item) => item.id !== link.id,
                                        ),
                                    )
                                }
                            />
                        </div>
                        <MenuLinkFields
                            link={link}
                            change={(next) =>
                                updateLinks(
                                    column.links.map((item) =>
                                        item.id === link.id
                                            ? { ...next, id: item.id }
                                            : item,
                                    ),
                                )
                            }
                        />
                    </li>
                ))}
            </ul>
            <div>
                <button
                    className="cms-button"
                    type="button"
                    disabled={column.links.length >= 24}
                    onClick={() =>
                        updateLinks([
                            ...column.links,
                            { id: menuEditorId(), ...emptyDestination },
                        ])
                    }
                >
                    <Plus size={16} aria-hidden="true" /> Add link
                </button>
            </div>
        </>
    );
}

export function MegaMenuTabFields({
    tab,
    change,
    promoPreview,
    upload,
}: {
    tab: MegaMenuTab;
    change: (tab: MegaMenuTab) => void;
    promoPreview?: string;
    upload: (file: File) => string | null;
}) {
    const { promo, footerLink } = tab;
    const image = promoPreview ?? promo?.image;
    const previewable =
        image &&
        (image.startsWith('blob:') ||
            image.startsWith('/commerce-assets/') ||
            image.startsWith('https://'));
    const newColumn = () => ({
        id: menuEditorId(),
        title: '',
        links: [{ id: menuEditorId(), ...emptyDestination }],
    });

    return (
        <div className="cms-panel">
            <h2>{tab.label || 'New tab'}</h2>
            <div className="grid items-start gap-3 sm:grid-cols-2">
                <TextField
                    label="Tab label"
                    value={tab.label}
                    onChange={(label) => change({ ...tab, label })}
                    maxLength={120}
                />
                <ArabicField label="Tab label" value={tab.labelAr} maxLength={120} onChange={(labelAr) => change({ ...tab, labelAr })} />
                <DestinationField
                    value={tab.href}
                    onChange={(href) => change({ ...tab, href })}
                    onPick={(choice) =>
                        change({
                            ...tab,
                            href: choice.href,
                            label: tab.label || choice.label,
                        })
                    }
                />
            </div>
            <p className="cms-hint">
                A tab with a destination opens as a link. Add columns or a promo
                to use a dropdown.
            </p>
            <TextField
                label="Overview link label"
                value={tab.overviewLabel}
                onChange={(overviewLabel) => change({ ...tab, overviewLabel })}
                maxLength={120}
                placeholder="Explore all skincare"
            />
            <ArabicField label="Overview link label" value={tab.overviewLabelAr} maxLength={120} onChange={(overviewLabelAr) => change({ ...tab, overviewLabelAr })} />
            <p className="cms-hint">
                Optional. Shows a link above the dropdown using the tab’s
                destination.
            </p>

            <section
                className="grid min-w-0 gap-3 border-t border-admin-line pt-4"
                aria-labelledby="mega-menu-columns-title"
            >
                <div className="cms-section-head">
                    <h2 id="mega-menu-columns-title">Columns</h2>
                    <button
                        className="cms-button"
                        type="button"
                        disabled={tab.columns.length >= 8}
                        onClick={() =>
                            change({
                                ...tab,
                                columns: [...tab.columns, newColumn()],
                            })
                        }
                    >
                        <Plus size={16} aria-hidden="true" /> Add column
                    </button>
                </div>
                {tab.columns.map((column, index) => (
                    <fieldset
                        key={column.id}
                        className="grid min-w-0 gap-3 rounded-xl border border-admin-line p-3"
                    >
                        <legend className="max-w-full px-1 text-sm font-semibold wrap-anywhere">
                            {column.title || `Column ${index + 1}`}
                        </legend>
                        <div className="flex justify-end">
                            <RowActions
                                name={column.title || `column ${index + 1}`}
                                index={index}
                                count={tab.columns.length}
                                onMove={(to) =>
                                    change({
                                        ...tab,
                                        columns: moved(tab.columns, index, to),
                                    })
                                }
                                onRemove={() =>
                                    change({
                                        ...tab,
                                        columns: tab.columns.filter(
                                            (item) => item.id !== column.id,
                                        ),
                                    })
                                }
                            />
                        </div>
                        <ColumnFields
                            column={column}
                            change={(next) =>
                                change({
                                    ...tab,
                                    columns: tab.columns.map((item) =>
                                        item.id === column.id ? next : item,
                                    ),
                                })
                            }
                        />
                    </fieldset>
                ))}
            </section>

            <section
                className="grid min-w-0 gap-3 border-t border-admin-line pt-4"
                aria-labelledby="mega-menu-promo-title"
            >
                <div className="cms-section-head">
                    <h2 id="mega-menu-promo-title">Promo tile</h2>
                    <button
                        className="cms-button"
                        type="button"
                        onClick={() =>
                            change({
                                ...tab,
                                promo: promo
                                    ? null
                                    : {
                                          title: '',
                                          action: '',
                                          href: '',
                                          image: '',
                                      },
                            })
                        }
                    >
                        {promo ? 'Remove promo' : 'Add promo'}
                    </button>
                </div>
                {promo && (
                    <>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <TextField
                                label="Promo title"
                                value={promo.title}
                                onChange={(title) =>
                                    change({
                                        ...tab,
                                        promo: { ...promo, title },
                                    })
                                }
                                maxLength={120}
                            />
                            <TextField
                                label="Promo action label"
                                value={promo.action ?? ''}
                                onChange={(action) =>
                                    change({
                                        ...tab,
                                        promo: { ...promo, action },
                                    })
                                }
                                maxLength={120}
                            />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <ArabicField label="Promo title" value={promo.titleAr} maxLength={120} onChange={(titleAr) => change({ ...tab, promo: { ...promo, titleAr } })} />
                            <ArabicField label="Promo action label" value={promo.actionAr} maxLength={120} onChange={(actionAr) => change({ ...tab, promo: { ...promo, actionAr } })} />
                        </div>
                        <DestinationField
                            value={promo.href}
                            onChange={(href) =>
                                change({ ...tab, promo: { ...promo, href } })
                            }
                            onPick={(choice) =>
                                change({
                                    ...tab,
                                    promo: {
                                        ...promo,
                                        href: choice.href,
                                        title: promo.title || choice.label,
                                    },
                                })
                            }
                        />
                        <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
                            <div className="grid gap-3">
                                <TextField
                                    label="Promo image URL"
                                    value={
                                        promo.image.startsWith('upload:')
                                            ? ''
                                            : promo.image
                                    }
                                    onChange={(image) =>
                                        change({
                                            ...tab,
                                            promo: { ...promo, image },
                                        })
                                    }
                                    maxLength={1000}
                                    placeholder="/commerce-assets/…"
                                />
                                <label className="cms-field">
                                    Upload promo image
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={(event) => {
                                            const file =
                                                event.target.files?.[0];
                                            if (!file) return;
                                            const image = upload(file);
                                            if (image)
                                                change({
                                                    ...tab,
                                                    promo: { ...promo, image },
                                                });
                                        }}
                                    />
                                </label>
                            </div>
                            {previewable && (
                                <img
                                    src={image}
                                    width={128}
                                    height={96}
                                    alt="Promo preview"
                                    className="aspect-[4/3] w-32 rounded-lg border border-admin-line object-cover"
                                />
                            )}
                        </div>
                    </>
                )}
            </section>

            <section
                className="grid min-w-0 gap-3 border-t border-admin-line pt-4"
                aria-labelledby="mega-menu-footer-title"
            >
                <div className="cms-section-head">
                    <h2 id="mega-menu-footer-title">Dropdown footer</h2>
                    <button
                        className="cms-button"
                        type="button"
                        onClick={() =>
                            change({
                                ...tab,
                                footerLink: footerLink
                                    ? null
                                    : { ...emptyDestination },
                            })
                        }
                    >
                        {footerLink ? 'Remove footer link' : 'Add footer link'}
                    </button>
                </div>
                <TextField
                    label="Footer text"
                    value={tab.footerText}
                    onChange={(footerText) => change({ ...tab, footerText })}
                    maxLength={180}
                />
                <ArabicField label="Footer text" value={tab.footerTextAr} maxLength={180} onChange={(footerTextAr) => change({ ...tab, footerTextAr })} />
                {footerLink && (
                    <MenuLinkFields
                        link={footerLink}
                        change={(link) => change({ ...tab, footerLink: link })}
                    />
                )}
            </section>
        </div>
    );
}
