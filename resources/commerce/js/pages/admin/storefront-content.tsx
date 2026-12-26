import { Head, Link, router } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import { Textarea } from '@ui-sdk/react/textarea';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ArabicField } from '@/components/admin/arabic-field';
import { ChoiceDropdown } from '@/components/choice-dropdown';

type Entry = {
    key: string;
    source: string;
    group: string;
    english: string;
    arabic: string;
};
type Copy = Pick<Entry, 'english' | 'arabic'>;
type Props = {
    groups: string[];
    filters: { group: string; search: string };
    entries: {
        data: Entry[];
        current_page: number;
        last_page: number;
        total: number;
    };
};

export default function StorefrontContent({ groups, filters, entries }: Props) {
    const [search, setSearch] = useState(filters.search);
    const [draft, setDraft] = useState<Record<string, Copy>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const dirty = Object.keys(draft).length > 0;

    useEffect(() => {
        setSearch(filters.search);
    }, [filters.search]);

    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    function change(entry: Entry, field: keyof Copy, value: string) {
        setDraft((previous) => {
            const next = {
                ...previous,
                [entry.key]: {
                    ...{ english: entry.english, arabic: entry.arabic },
                    ...previous[entry.key],
                    [field]: value,
                },
            };
            if (
                next[entry.key].english === entry.english &&
                next[entry.key].arabic === entry.arabic
            ) {
                delete next[entry.key];
            }
            return next;
        });
        setErrors({});
    }

    function visit(group: string, query: string, page = 1) {
        router.get(
            '/admin/storefront-content',
            { group, search: query.trim(), page },
            { preserveScroll: false, replace: true },
        );
    }

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!dirty || saving) return;
        const updates = Object.entries(draft).map(([key, copy]) => ({
            key,
            ...copy,
        }));
        setSaving(true);
        router.put(
            '/admin/storefront-content',
            { entries: updates },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setDraft({});
                    setErrors({});
                    toast.success('Storefront text saved');
                },
                onError: (messages) => {
                    setErrors(messages);
                    toast.error(
                        Object.values(messages)[0] ??
                            'Could not save storefront text',
                    );
                },
                onFinish: () => setSaving(false),
            },
        );
    }

    function errorFor(key: string, field: keyof Copy) {
        const index = Object.keys(draft).indexOf(key);
        return errors[`entries.${index}.${field}`];
    }

    return (
        <div className="cms-admin">
            <Head title="Storefront content" />
            <header className="cms-toolbar">
                <div>
                    <h1>Storefront content</h1>
                    <p className="cms-hint mt-1">
                        Edit the text customers see. Leave Arabic blank to show
                        the English copy.
                    </p>
                </div>
                <div className="cms-actions">
                    <Link href="/admin/mega-menu" className="cms-button">
                        Mega menu
                    </Link>
                    <a href="/" className="cms-button">
                        View storefront
                    </a>
                    {dirty && (
                        <Button
                            type="button"
                            className="cms-button"
                            onClick={() => {
                                setDraft({});
                                setErrors({});
                            }}
                            disabled={saving}
                        >
                            Reset changes
                        </Button>
                    )}
                    <Button
                        type="submit"
                        form="storefront-copy-form"
                        className="cms-primary min-h-11"
                        disabled={!dirty || saving}
                    >
                        {saving ? 'Saving…' : 'Save storefront text'}
                    </Button>
                </div>
            </header>

            <form
                className="admin-modal-section mb-4 grid gap-3 p-4 sm:grid-cols-[minmax(10rem,1fr)_minmax(14rem,2fr)_auto] sm:items-end"
                onSubmit={(event) => {
                    event.preventDefault();
                    visit(filters.group, search);
                }}
            >
                <div className="min-w-0 space-y-1.5">
                    <label
                        htmlFor="storefront-copy-group"
                        className="text-admin-ink block text-[13px] font-medium"
                    >
                        Page group
                    </label>
                    <ChoiceDropdown
                        id="storefront-copy-group"
                        label="Page group"
                        value={filters.group || 'all'}
                        disabled={dirty || saving}
                        options={[
                            { value: 'all', label: 'All pages' },
                            ...groups.map((group) => ({
                                value: group,
                                label: group,
                            })),
                        ]}
                        onChange={(value) =>
                            visit(value === 'all' ? '' : value, search)
                        }
                        searchable={false}
                        className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                    />
                </div>
                <div className="min-w-0 space-y-1.5">
                    <label
                        htmlFor="storefront-copy-search"
                        className="text-admin-ink block text-[13px] font-medium"
                    >
                        Search text
                    </label>
                    <Input
                        id="storefront-copy-search"
                        type="search"
                        value={search}
                        maxLength={160}
                        disabled={dirty || saving}
                        onChange={(event) => setSearch(event.target.value)}
                        className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                    />
                </div>
                <Button
                    type="submit"
                    className="cms-button min-h-11"
                    disabled={dirty || saving}
                >
                    Search
                </Button>
            </form>

            <form
                id="storefront-copy-form"
                onSubmit={save}
                className="space-y-3"
            >
                {entries.data.map((entry) => {
                    const current = draft[entry.key] ?? entry;
                    const id = 'english-' + entry.key;
                    return (
                        <section
                            key={entry.key}
                            className="admin-modal-section space-y-2 p-4"
                        >
                            <p className="text-admin-muted text-xs">
                                {entry.group}
                            </p>
                            {entry.source !== current.english && (
                                <p className="text-admin-muted text-sm">
                                    Original text: {entry.source}
                                </p>
                            )}
                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="min-w-0 space-y-1.5">
                                    <label
                                        htmlFor={id}
                                        className="text-admin-ink block text-[13px] font-medium"
                                    >
                                        English
                                    </label>
                                    <Textarea
                                        id={id}
                                        rows={3}
                                        lang="en"
                                        dir="ltr"
                                        value={current.english}
                                        maxLength={2000}
                                        aria-invalid={Boolean(
                                            errorFor(entry.key, 'english'),
                                        )}
                                        onChange={(event) =>
                                            change(
                                                entry,
                                                'english',
                                                event.target.value,
                                            )
                                        }
                                        className="admin-glass-input w-full rounded-xl px-3 py-2 text-sm"
                                    />
                                    {errorFor(entry.key, 'english') && (
                                        <p className="text-admin-danger text-sm">
                                            {errorFor(entry.key, 'english')}
                                        </p>
                                    )}
                                </div>
                                <ArabicField
                                    label="Storefront text"
                                    multiline
                                    value={current.arabic}
                                    maxLength={2000}
                                    onChange={(value) =>
                                        change(entry, 'arabic', value)
                                    }
                                    error={errorFor(entry.key, 'arabic')}
                                />
                            </div>
                        </section>
                    );
                })}
                {!entries.data.length && (
                    <p className="admin-modal-section text-admin-muted p-5 text-sm">
                        No text matches your search.
                    </p>
                )}
            </form>

            {entries.last_page > 1 && (
                <nav
                    aria-label="Storefront text pages"
                    className="mt-4 flex flex-wrap items-center justify-end gap-3"
                >
                    {dirty && (
                        <p className="text-admin-muted text-sm">
                            Save or reset your edits to change pages.
                        </p>
                    )}
                    <Button
                        type="button"
                        className="cms-button"
                        disabled={dirty || entries.current_page <= 1}
                        onClick={() =>
                            visit(
                                filters.group,
                                filters.search,
                                entries.current_page - 1,
                            )
                        }
                    >
                        Previous
                    </Button>
                    <span className="text-admin-muted text-sm">
                        Page {entries.current_page} of {entries.last_page}
                    </span>
                    <Button
                        type="button"
                        className="cms-button"
                        disabled={
                            dirty || entries.current_page >= entries.last_page
                        }
                        onClick={() =>
                            visit(
                                filters.group,
                                filters.search,
                                entries.current_page + 1,
                            )
                        }
                    >
                        Next
                    </Button>
                </nav>
            )}
        </div>
    );
}
