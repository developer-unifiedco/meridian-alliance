import { router, useForm } from '@inertiajs/react';
import {
    AlertDialog,
    AlertDialogBackdrop,
    AlertDialogClose,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Textarea } from '@ui-sdk/react/textarea';
import { useEffect, useRef, useState, type FormEvent } from 'react';

const knowledgeUrl = '/admin/chatbot/knowledge';
const number = new Intl.NumberFormat('en');

type Entry = {
    id: number;
    title: string;
    content: string;
    is_active: boolean | 0 | 1;
};

export type Knowledge = {
    entries: Entry[];
    maxEntries: number;
    maxTitleCharacters: number;
    maxContentCharacters: number;
};

function EntryEditor({
    entry,
    maxTitleCharacters,
    maxContentCharacters,
    onClose,
}: Omit<Knowledge, 'entries' | 'maxEntries'> & {
    entry?: Entry;
    onClose: (notice?: string) => void;
}) {
    const title = useRef<HTMLInputElement>(null);
    const content = useRef<HTMLTextAreaElement>(null);
    const form = useForm({
        title: entry?.title ?? '',
        content: entry?.content ?? '',
        is_active: entry ? Boolean(entry.is_active) : true,
    });
    const [error, setError] = useState('');

    useEffect(() => title.current?.focus(), []);

    useEffect(() => {
        if (form.processing) return;
        if (form.errors.title) title.current?.focus();
        else if (form.errors.content) content.current?.focus();
    }, [form.errors.title, form.errors.content, form.processing]);

    useEffect(() => {
        if (!form.isDirty) return;

        const beforeUnload = (event: BeforeUnloadEvent) =>
            event.preventDefault();
        window.addEventListener('beforeunload', beforeUnload);

        return () => window.removeEventListener('beforeunload', beforeUnload);
    }, [form.isDirty]);

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (form.processing) return;

        setError('');
        form.submit(
            entry ? 'put' : 'post',
            entry ? `${knowledgeUrl}/${entry.id}` : knowledgeUrl,
            {
                errorBag: 'chatbotKnowledge',
                preserveScroll: true,
                onSuccess: () =>
                    onClose(
                        entry
                            ? 'Knowledge entry updated.'
                            : 'Knowledge entry added.',
                    ),
                onError: (errors) => {
                    if (!errors.title && !errors.content) {
                        setError(
                            String(
                                errors.knowledge ??
                                    errors.is_active ??
                                    'Couldn’t save the entry. Try again.',
                            ),
                        );
                    }
                },
                onHttpException: () => {
                    setError(
                        'Couldn’t save the entry. Refresh the list and try again.',
                    );
                    return false;
                },
                onNetworkError: () => {
                    setError(
                        'Couldn’t connect. Check your connection and try again.',
                    );
                    return false;
                },
            },
        );
    }

    return (
        <form
            className="cms-form border-t border-admin-line pt-4"
            onSubmit={save}
            autoComplete="off"
            aria-labelledby="knowledge-editor-title"
        >
            <h3 id="knowledge-editor-title" className="text-sm font-semibold">
                {entry ? 'Edit knowledge entry' : 'New knowledge entry'}
            </h3>
            <div className="cms-field">
                <label htmlFor="knowledge-title">Title</label>
                <Input
                    id="knowledge-title"
                    ref={title}
                    name="title"
                    dir="auto"
                    required
                    value={form.data.title}
                    disabled={form.processing}
                    aria-invalid={Boolean(form.errors.title)}
                    aria-describedby={
                        form.errors.title
                            ? 'knowledge-title-limit knowledge-title-error'
                            : 'knowledge-title-limit'
                    }
                    onValueChange={(value) => {
                        form.clearErrors('title');
                        form.setData('title', value);
                    }}
                />
                <p id="knowledge-title-limit" className="cms-hint">
                    Up to {number.format(maxTitleCharacters)} characters.
                </p>
                {form.errors.title && (
                    <p
                        id="knowledge-title-error"
                        className="text-admin-danger"
                        role="alert"
                    >
                        {form.errors.title}
                    </p>
                )}
            </div>
            <div className="cms-field">
                <label htmlFor="knowledge-content">Content</label>
                <Textarea
                    id="knowledge-content"
                    ref={content}
                    name="content"
                    dir="auto"
                    rows={5}
                    required
                    value={form.data.content}
                    disabled={form.processing}
                    aria-invalid={Boolean(form.errors.content)}
                    aria-describedby={
                        form.errors.content
                            ? 'knowledge-content-limit knowledge-content-error'
                            : 'knowledge-content-limit'
                    }
                    onValueChange={(value) => {
                        form.clearErrors('content');
                        form.setData('content', value);
                    }}
                />
                <p
                    id="knowledge-content-limit"
                    className="cms-hint tabular-nums"
                >
                    {number.format(Array.from(form.data.content.trim()).length)}{' '}
                    / {number.format(maxContentCharacters)} characters
                </p>
                {form.errors.content && (
                    <p
                        id="knowledge-content-error"
                        className="text-admin-danger"
                        role="alert"
                    >
                        {form.errors.content}
                    </p>
                )}
            </div>
            <div className="flex min-h-11 items-center gap-3">
                <Switch
                    id="knowledge-active"
                    className="chatbot-settings-switch"
                    checked={form.data.is_active}
                    readOnly={form.processing}
                    onCheckedChange={(value) =>
                        form.setData('is_active', value)
                    }
                >
                    <SwitchThumb className="chatbot-settings-thumb" />
                </Switch>
                <label
                    htmlFor="knowledge-active"
                    className="cursor-pointer text-sm font-medium"
                >
                    Active entry
                </label>
            </div>
            {error && (
                <p className="text-sm text-admin-danger" role="alert">
                    {error}
                </p>
            )}
            <div className="cms-actions">
                <Button
                    type="submit"
                    className="cms-primary min-h-11"
                    disabled={form.processing}
                >
                    {form.processing
                        ? 'Saving…'
                        : entry
                          ? 'Save changes'
                          : 'Save entry'}
                </Button>
                <Button
                    type="button"
                    className="cms-button min-h-11"
                    disabled={form.processing}
                    onClick={() => onClose()}
                >
                    Cancel
                </Button>
            </div>
        </form>
    );
}

function DeleteEntry({
    entry,
    disabled,
    onDeleted,
}: {
    entry: Entry;
    disabled: boolean;
    onDeleted: () => void;
}) {
    const [error, setError] = useState('');

    function remove() {
        setError('');

        return new Promise<void>((resolve, reject) => {
            const failed = () => {
                setError(
                    'Couldn’t delete the entry. Refresh the list and try again.',
                );
                reject(new Error('Knowledge deletion failed.'));
            };

            router.delete(`${knowledgeUrl}/${entry.id}`, {
                preserveScroll: true,
                errorBag: 'chatbotKnowledge',
                onSuccess: () => {
                    resolve();
                    onDeleted();
                },
                onError: failed,
                onCancel: () => resolve(),
                onHttpException: () => {
                    failed();
                    return false;
                },
                onNetworkError: () => {
                    failed();
                    return false;
                },
            });
        });
    }

    return (
        <AlertDialog
            onOpenChange={(open) => {
                if (open) setError('');
            }}
        >
            <AlertDialogTrigger
                className="cms-button min-h-11"
                aria-label={`Delete ${entry.title}`}
                disabled={disabled}
            >
                Delete
            </AlertDialogTrigger>
            <AlertDialogBackdrop className="admin-modal-backdrop chatbot-knowledge-backdrop" />
            <AlertDialogContent className="admin-glass-dialog chatbot-knowledge-dialog">
                <AlertDialogTitle className="admin-dialog-title text-base font-semibold">
                    Delete knowledge entry?
                </AlertDialogTitle>
                <AlertDialogDescription className="cms-hint wrap-anywhere">
                    <bdi>{entry.title}</bdi> will be permanently deleted.
                </AlertDialogDescription>
                {error && (
                    <p className="text-sm text-admin-danger" role="alert">
                        {error}
                    </p>
                )}
                <div className="cms-actions justify-end">
                    <AlertDialogClose className="cms-button min-h-11">
                        Cancel
                    </AlertDialogClose>
                    <AlertDialogClose
                        className="cms-button chatbot-knowledge-delete min-h-11"
                        action={remove}
                    >
                        Delete entry
                    </AlertDialogClose>
                </div>
            </AlertDialogContent>
        </AlertDialog>
    );
}

export function ChatbotKnowledge({
    entries,
    maxEntries,
    maxTitleCharacters,
    maxContentCharacters,
}: Knowledge) {
    const [editor, setEditor] = useState<number | 'new' | null>(null);
    const [notice, setNotice] = useState('');
    const addButton = useRef<HTMLButtonElement>(null);
    const openedFrom = useRef<HTMLElement>(null);
    const editing = entries.find((entry) => entry.id === editor);
    const atCapacity = entries.length >= maxEntries;

    function open(next: number | 'new', trigger: HTMLElement) {
        if (editor !== null) return;

        openedFrom.current = trigger;
        setNotice('');
        setEditor(next);
    }

    function close(message?: string) {
        setEditor(null);
        if (message) setNotice(message);
        requestAnimationFrame(() => openedFrom.current?.focus());
    }

    return (
        <section
            className="cms-panel"
            aria-labelledby="chatbot-knowledge-title"
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                    <h2 id="chatbot-knowledge-title">Store knowledge</h2>
                    <p className="cms-hint">
                        Add delivery details, returns policies, and other
                        answers about your store.
                    </p>
                </div>
                <Button
                    ref={addButton}
                    type="button"
                    className="cms-primary min-h-11"
                    aria-disabled={atCapacity || editor !== null}
                    aria-describedby={
                        atCapacity ? 'knowledge-count' : undefined
                    }
                    onClick={(event) => {
                        if (!atCapacity) open('new', event.currentTarget);
                    }}
                >
                    Add entry
                </Button>
            </div>
            {(editor === 'new' || editing) && (
                <EntryEditor
                    key={editor}
                    entry={editing}
                    maxTitleCharacters={maxTitleCharacters}
                    maxContentCharacters={maxContentCharacters}
                    onClose={close}
                />
            )}
            {entries.length === 0 ? (
                <p className="cms-hint border-t border-admin-line pt-3">
                    No knowledge entries yet.
                </p>
            ) : (
                <ul
                    className="divide-y divide-admin-line border-y border-admin-line"
                    aria-label="Knowledge entries"
                >
                    {entries.map((entry) => (
                        <li
                            key={entry.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                            <div className="min-w-0 flex-[1_1_16rem]">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <h3
                                        className="min-w-0 text-sm font-semibold wrap-anywhere"
                                        dir="auto"
                                    >
                                        {entry.title}
                                    </h3>
                                    <span
                                        className="chatbot-knowledge-status"
                                        data-active={Boolean(entry.is_active)}
                                    >
                                        {entry.is_active
                                            ? 'Active'
                                            : 'Inactive'}
                                    </span>
                                </div>
                                <p
                                    className="cms-hint mt-1 line-clamp-2 wrap-anywhere whitespace-pre-line"
                                    dir="auto"
                                >
                                    {entry.content}
                                </p>
                            </div>
                            <div className="cms-actions">
                                <Button
                                    type="button"
                                    className="cms-button min-h-11"
                                    aria-label={`Edit ${entry.title}`}
                                    aria-disabled={editor !== null}
                                    onClick={(event) =>
                                        open(entry.id, event.currentTarget)
                                    }
                                >
                                    Edit
                                </Button>
                                <DeleteEntry
                                    entry={entry}
                                    disabled={editor !== null}
                                    onDeleted={() => {
                                        setNotice('Knowledge entry deleted.');
                                        requestAnimationFrame(() =>
                                            addButton.current?.focus(),
                                        );
                                    }}
                                />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            <p id="knowledge-count" className="cms-hint tabular-nums">
                {number.format(entries.length)} of {number.format(maxEntries)}{' '}
                entries
                {atCapacity && '. Delete an entry to make room.'}
            </p>
            <p role="status" className={notice ? 'cms-hint' : 'sr-only'}>
                {notice}
            </p>
        </section>
    );
}
