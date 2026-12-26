import { Head, router } from '@inertiajs/react';
import { Checkbox, CheckboxIndicator } from '@ui-sdk/react/checkbox';
import { Check, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
    MegaMenuTabFields,
    menuEditorId,
} from '@/components/admin/mega-menu-fields';
import { moved, RowActions } from '@/components/homepage/section-editor';
import { hasMegaMenuPanel, type MegaMenuTab } from '@/data/mega-menu';
import { PageManagementTabs } from '@/components/admin/page-management-tabs';
import { PagePreview } from '@/components/admin/page-preview';

type Props = {
    enabled: boolean;
    ready: boolean;
    revision: number;
    tabs: MegaMenuTab[];
    catalogueTabs: MegaMenuTab[];
};

export default function MegaMenuEditor({
    enabled,
    ready,
    revision,
    tabs,
    catalogueTabs,
}: Props) {
    const [draft, setDraft] = useState(tabs);
    const [custom, setCustom] = useState(enabled);
    const [selectedId, setSelectedId] = useState(tabs[0]?.id);
    const [errors, setErrors] = useState<string[]>([]);
    const [notice, setNotice] = useState('');
    const [saving, setSaving] = useState(false);
    const media = useRef<Record<string, { file: File; url: string }>>({});
    const errorSummary = useRef<HTMLUListElement>(null);
    const tabEditor = useRef<HTMLDivElement>(null);
    const active = draft.find(({ id }) => id === selectedId) ?? draft[0];
    const dirty =
        custom !== enabled || JSON.stringify(draft) !== JSON.stringify(tabs);
    const previewTabs = draft.map((tab) => {
        if (tab.promo?.image !== `upload:${tab.id}`) return tab;
        const image = media.current[tab.id]?.url;
        return { ...tab, promo: image ? { ...tab.promo, image } : null };
    });

    useEffect(() => {
        if (!dirty) return;
        const beforeUnload = (event: BeforeUnloadEvent) =>
            event.preventDefault();
        window.addEventListener('beforeunload', beforeUnload);
        return () => window.removeEventListener('beforeunload', beforeUnload);
    }, [dirty]);

    useEffect(() => {
        const previews = media.current;
        return () =>
            Object.values(previews).forEach(({ url }) =>
                URL.revokeObjectURL(url),
            );
    }, []);

    useEffect(() => {
        if (errors.length) errorSummary.current?.focus();
    }, [errors]);

    function selectTab(id: string) {
        setSelectedId(id);
        requestAnimationFrame(() => tabEditor.current?.focus());
    }

    function change(next: MegaMenuTab[]) {
        setDraft(next);
        setErrors([]);
        setNotice('');
    }

    function addTab() {
        const id = menuEditorId();
        if (draft.length === 0) setCustom(true);
        change([
            ...draft,
            {
                id,
                label: '',
                href: '',
                overviewLabel: '',
                columns: [],
                promo: null,
                footerText: '',
                footerLink: null,
            },
        ]);
        selectTab(id);
    }

    function upload(tabId: string, file: File) {
        if (
            !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
            file.size > 2 * 1024 * 1024
        ) {
            setErrors(['Choose a JPEG, PNG or WebP image up to 2 MB.']);
            return null;
        }
        const old = media.current[tabId];
        if (old) URL.revokeObjectURL(old.url);
        media.current[tabId] = { file, url: URL.createObjectURL(file) };
        return `upload:${tabId}`;
    }

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!ready || !dirty || saving) return;

        const uploads = Object.fromEntries(
            Object.entries(media.current)
                .filter(([id]) =>
                    draft.some((tab) => tab.promo?.image === `upload:${id}`),
                )
                .map(([id, { file }]) => [id, file]),
        );
        setSaving(true);
        setErrors([]);
        setNotice('');

        router.post(
            '/admin/mega-menu',
            {
                enabled: custom,
                revision,
                content: JSON.stringify(draft),
                uploads,
            },
            {
                preserveScroll: true,
                onError: (errors) =>
                    setErrors(Object.values(errors).flat().map(String)),
                onSuccess: ({ props }) => {
                    const saved = props as unknown as Props;
                    setDraft(saved.tabs);
                    setCustom(saved.enabled);
                    setNotice(
                        saved.enabled
                            ? 'Custom mega menu is live.'
                            : 'The storefront is using the catalogue menu.',
                    );
                    for (const [id, { url }] of Object.entries(media.current)) {
                        URL.revokeObjectURL(url);
                        delete media.current[id];
                    }
                },
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <form className="cms-admin" onSubmit={save}>
            <Head title="Mega Menu" />
            <header className="cms-toolbar">
                <div>
                    <h1>Mega menu</h1>
                    <p className="cms-hint mt-1">
                        Manage the tabs and dropdowns in the storefront
                        navigation.
                    </p>
                </div>
                <div className="cms-actions">
                    <a href="#page-preview" className="cms-button xl:hidden">
                        Preview draft
                    </a>
                    {dirty && (
                        <button
                            className="cms-button"
                            type="button"
                            disabled={saving}
                            onClick={() => {
                                change(tabs);
                                setCustom(enabled);
                            }}
                        >
                            Reset changes
                        </button>
                    )}
                    <button
                        className="cms-primary hover:bg-admin-accent/85 min-h-11"
                        type="submit"
                        disabled={!ready || !dirty || saving}
                    >
                        {saving ? 'Saving…' : 'Save menu'}
                    </button>
                </div>
            </header>
            <PageManagementTabs current="mega-menu" dirty={dirty} />

            {!ready && (
                <p
                    role="status"
                    className="cms-panel text-admin-warning text-sm"
                >
                    Run the mega menu migration to enable saving.
                </p>
            )}
            {errors.length > 0 && (
                <ul
                    ref={errorSummary}
                    tabIndex={-1}
                    role="alert"
                    className="cms-panel text-admin-danger text-sm"
                >
                    {errors.map((error, index) => (
                        <li key={`${index}-${error}`}>{error}</li>
                    ))}
                </ul>
            )}
            {notice && (
                <p role="status" className="text-admin-positive text-sm">
                    {notice}
                </p>
            )}

            <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(22rem,0.9fr)_minmax(0,1.1fr)]">
                <fieldset disabled={saving} className="grid min-w-0 gap-4">
                    <div className="cms-panel gap-2">
                        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-sm font-semibold">
                            <Checkbox
                                checked={custom}
                                aria-describedby="mega-menu-fallback-hint"
                                className="border-admin-control data-checked:border-admin-accent data-checked:bg-admin-accent data-checked:text-admin-on-accent grid size-5 place-items-center rounded border"
                                onCheckedChange={(value) => {
                                    setCustom(value === true);
                                    setErrors([]);
                                    setNotice('');
                                }}
                            >
                                <CheckboxIndicator>
                                    <Check
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                </CheckboxIndicator>
                            </Checkbox>
                            Use custom mega menu
                        </label>
                        <p className="cms-hint" id="mega-menu-fallback-hint">
                            When off, the menu is built automatically from the
                            catalogue. Your custom tabs stay saved.
                        </p>
                    </div>

                    <div className="grid min-w-0 items-start gap-4">
                        <section
                            className="cms-panel"
                            aria-labelledby="mega-menu-tabs-title"
                        >
                            <div className="cms-section-head flex-wrap">
                                <h2 id="mega-menu-tabs-title">Tabs</h2>
                                <button
                                    type="button"
                                    className="cms-button"
                                    disabled={draft.length >= 24}
                                    onClick={addTab}
                                >
                                    <Plus size={16} aria-hidden="true" /> Add
                                    tab
                                </button>
                            </div>
                            {draft.length > 0 ? (
                                <ol className="divide-admin-line divide-y">
                                    {draft.map((tab, index) => (
                                        <li
                                            key={tab.id}
                                            className="flex min-w-0 items-center gap-2 py-2"
                                        >
                                            <button
                                                type="button"
                                                className={`min-h-11 min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-start text-sm font-semibold wrap-anywhere ${tab.id === active?.id ? 'bg-admin-selected text-admin-on-selected' : 'text-admin-ink hover:bg-admin-ink/10'}`}
                                                aria-pressed={
                                                    tab.id === active?.id
                                                }
                                                onClick={() =>
                                                    selectTab(tab.id)
                                                }
                                            >
                                                {tab.label || 'New tab'}
                                                <small className="block text-xs font-normal">
                                                    {hasMegaMenuPanel(tab)
                                                        ? 'Dropdown'
                                                        : 'Link'}
                                                </small>
                                            </button>
                                            <RowActions
                                                name={
                                                    tab.label ||
                                                    `tab ${index + 1}`
                                                }
                                                index={index}
                                                count={draft.length}
                                                onMove={(to) =>
                                                    change(
                                                        moved(draft, index, to),
                                                    )
                                                }
                                                onRemove={() =>
                                                    change(
                                                        draft.filter(
                                                            (item) =>
                                                                item.id !==
                                                                tab.id,
                                                        ),
                                                    )
                                                }
                                            />
                                        </li>
                                    ))}
                                </ol>
                            ) : (
                                <div className="space-y-3">
                                    <p className="cms-hint">
                                        Add a tab or start with the live catalogue links.
                                    </p>
                                    <button
                                        className="cms-button"
                                        type="button"
                                        onClick={() => {
                                            change(catalogueTabs);
                                            setCustom(true);
                                            setSelectedId(catalogueTabs[0]?.id);
                                        }}
                                    >
                                        Start from catalogue
                                    </button>
                                </div>
                            )}
                        </section>
                        {active && (
                            <div
                                key={active.id}
                                ref={tabEditor}
                                tabIndex={-1}
                                aria-label="Selected tab settings"
                                className="admin-tab-reveal min-w-0"
                            >
                                <MegaMenuTabFields
                                    key={active.id}
                                    tab={active}
                                    change={(tab) =>
                                        change(
                                            draft.map((item) =>
                                                item.id === tab.id ? tab : item,
                                            ),
                                        )
                                    }
                                    promoPreview={
                                        active.promo?.image ===
                                        `upload:${active.id}`
                                            ? media.current[active.id]?.url
                                            : undefined
                                    }
                                    upload={(file) => upload(active.id, file)}
                                />
                            </div>
                        )}
                    </div>
                </fieldset>
                <PagePreview
                    title="Navigation preview"
                    draft={{
                        page: 'navigation',
                        megaMenu: custom ? previewTabs : undefined,
                        useCatalogueMenu: !custom,
                        focus:
                            active && custom
                                ? 'mega-managed-' + active.id
                                : undefined,
                    }}
                />
            </div>
        </form>
    );
}
