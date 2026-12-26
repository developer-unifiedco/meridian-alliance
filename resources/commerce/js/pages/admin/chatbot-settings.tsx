import { Head, router, useForm, usePoll } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import {
    Progress,
    ProgressIndicator,
    ProgressTrack,
} from '@ui-sdk/react/progress';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Textarea } from '@ui-sdk/react/textarea';
import { Check, KeyRound } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
    ChatbotKnowledge,
    type Knowledge,
} from '@/components/admin/chatbot-knowledge';
import { ChoiceDropdown } from '@/components/choice-dropdown';

const settingsUrl = '/admin/chatbot';
const customModel = '__custom_model__';
const embeddingCount = new Intl.NumberFormat('en-IN');

type Settings = {
    enabled: boolean;
    maskedKey: string | null;
    keyValidated: boolean;
    chatModel: string;
    embeddingModel: string;
    greeting: string;
    dailyMessageCap: number;
};

type Props = {
    settings: Settings;
    defaults: Pick<Settings, 'chatModel' | 'embeddingModel'>;
    reindexRun: ReindexRun | null;
    knowledge: Knowledge;
};

type ReindexRun = {
    status: 'queued' | 'preparing' | 'publishing' | 'completed' | 'failed';
    prepared: number;
    total: number;
    error: string | null;
};

function FieldError({ id, message }: { id: string; message?: string }) {
    return message ? (
        <p id={id} className="text-sm text-admin-danger" role="alert">
            {message}
        </p>
    ) : null;
}

function ModelField({
    id,
    label,
    value,
    presets,
    help,
    error,
    onChange,
}: {
    id: string;
    label: string;
    value: string;
    presets: string[];
    help: string;
    error?: string;
    onChange: (value: string) => void;
}) {
    const preset = presets.includes(value);
    const customField = useRef<HTMLInputElement>(null);
    const helpId = `${id}-help`;
    const errorId = `${id}-error`;
    const describedBy = error ? `${helpId} ${errorId}` : helpId;

    return (
        <div className="cms-field">
            <label htmlFor={id}>{label}</label>
            <ChoiceDropdown
                id={id}
                label={label}
                value={preset ? value : customModel}
                aria-describedby={describedBy}
                aria-invalid={Boolean(error)}
                options={[
                    ...presets.map((model) => ({ value: model, label: model })),
                    { value: customModel, label: 'Custom model ID' },
                ]}
                className="cms-input min-h-11 w-full"
                popupClassName="chatbot-model-popup"
                onChange={(next) => {
                    if (next === customModel) {
                        onChange(preset ? '' : value);
                        requestAnimationFrame(() =>
                            customField.current?.focus(),
                        );
                    } else {
                        onChange(next);
                    }
                }}
            />
            {!preset && (
                <>
                    <label htmlFor={`${id}-custom`}>
                        Custom {label.toLowerCase()} ID
                    </label>
                    <Input
                        id={`${id}-custom`}
                        ref={customField}
                        name={`${id}-custom`}
                        value={value}
                        required
                        maxLength={255}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        aria-describedby={describedBy}
                        aria-invalid={Boolean(error)}
                        onValueChange={onChange}
                    />
                </>
            )}
            <p id={helpId} className="cms-hint">
                {help}
            </p>
            <FieldError id={errorId} message={error} />
        </div>
    );
}

function ChatbotAvailability({
    enabled,
    keyValidated,
}: Pick<Settings, 'enabled' | 'keyValidated'>) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string>();
    const [notice, setNotice] = useState('');

    function change(next: boolean) {
        if (saving || (next && !keyValidated)) return;

        setSaving(true);
        setError(undefined);
        setNotice('');
        router.put(
            `${settingsUrl}/enabled`,
            { enabled: next },
            {
                preserveScroll: true,
                onError: (errors) => setError(errors.enabled),
                onSuccess: () =>
                    setNotice(
                        next
                            ? 'Storefront chatbot enabled.'
                            : 'Storefront chatbot disabled.',
                    ),
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <div className="grid w-full gap-1 border-t border-admin-line pt-3 md:w-fit md:min-w-64 md:border-t-0 md:pt-0">
            <div className="flex items-center justify-between gap-4">
                <label
                    htmlFor="chatbot-enabled"
                    className="text-sm font-semibold"
                >
                    Storefront chatbot
                </label>
                <Switch
                    id="chatbot-enabled"
                    className="chatbot-settings-switch"
                    checked={enabled}
                    disabled={!enabled && !keyValidated}
                    readOnly={saving}
                    aria-describedby="chatbot-enabled-help"
                    onCheckedChange={change}
                >
                    <SwitchThumb className="chatbot-settings-thumb" />
                </Switch>
            </div>
            <p id="chatbot-enabled-help" className="cms-hint" role="status">
                {saving
                    ? 'Updating storefront visibility…'
                    : notice ||
                      (keyValidated
                          ? 'Changes apply immediately.'
                          : 'Validate an API key to turn it on.')}
            </p>
            <FieldError id="chatbot-enabled-error" message={error} />
        </div>
    );
}

function GeminiConnection({
    maskedKey,
    keyValidated,
}: Pick<Settings, 'maskedKey' | 'keyValidated'>) {
    const [editing, setEditing] = useState(false);
    const [notice, setNotice] = useState('');
    const input = useRef<HTMLInputElement>(null);
    const action = useRef<HTMLButtonElement>(null);
    const form = useForm({ api_key: '' });

    useEffect(() => {
        if (editing) input.current?.focus();
    }, [editing]);

    function close() {
        form.resetAndClearErrors();
        setEditing(false);
        requestAnimationFrame(() => action.current?.focus());
    }

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        form.put(`${settingsUrl}/key`, {
            preserveScroll: true,
            onSuccess: () => {
                close();
                setNotice('API key validated and saved.');
            },
            onError: () => input.current?.focus(),
        });
    }

    return (
        <section
            className="cms-panel"
            aria-labelledby="chatbot-connection-heading"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                    <h2 id="chatbot-connection-heading">Gemini connection</h2>
                    <p className="cms-hint">
                        The app checks the key with a small embedding request
                        before saving it.
                    </p>
                </div>
                {keyValidated && (
                    <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-admin-selected px-2.5 text-xs font-semibold text-admin-on-selected">
                        <Check size={14} aria-hidden="true" /> Key validated
                    </span>
                )}
            </div>

            <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-admin-line pt-3">
                <div>
                    <p className="text-sm font-semibold">Gemini API key</p>
                    <p
                        className={
                            maskedKey
                                ? 'mt-1 font-mono text-sm text-admin-muted'
                                : 'cms-hint mt-1'
                        }
                    >
                        {maskedKey ?? 'No key saved'}
                    </p>
                    {maskedKey && !keyValidated && (
                        <p className="cms-hint mt-1">Validation required</p>
                    )}
                </div>
                {!editing && (
                    <Button
                        type="button"
                        ref={action}
                        className="cms-button min-h-11"
                        onClick={() => {
                            setEditing(true);
                            setNotice('');
                        }}
                    >
                        <KeyRound size={16} aria-hidden="true" />
                        {maskedKey ? 'Replace API key' : 'Add API key'}
                    </Button>
                )}
            </div>

            {editing && (
                <form
                    className="grid max-w-xl gap-3"
                    onSubmit={save}
                    autoComplete="off"
                >
                    <div className="cms-field">
                        <label htmlFor="chatbot-api-key">
                            {maskedKey
                                ? 'New Gemini API key'
                                : 'Gemini API key'}
                        </label>
                        <Input
                            ref={input}
                            id="chatbot-api-key"
                            type="password"
                            name="api_key"
                            autoComplete="new-password"
                            required
                            minLength={12}
                            maxLength={512}
                            spellCheck={false}
                            value={form.data.api_key}
                            readOnly={form.processing}
                            aria-invalid={Boolean(form.errors.api_key)}
                            aria-describedby={
                                form.errors.api_key
                                    ? 'chatbot-api-key-error'
                                    : undefined
                            }
                            onValueChange={(value) => {
                                form.setData('api_key', value.trim());
                                form.clearErrors('api_key');
                            }}
                        />
                        <FieldError
                            id="chatbot-api-key-error"
                            message={form.errors.api_key}
                        />
                    </div>

                    <div className="cms-actions">
                        <Button
                            type="submit"
                            className="cms-primary min-h-11"
                            disabled={form.processing}
                        >
                            {form.processing
                                ? 'Validating…'
                                : 'Validate and save key'}
                        </Button>
                        <Button
                            type="button"
                            className="cms-button min-h-11"
                            disabled={form.processing}
                            onClick={close}
                        >
                            Cancel
                        </Button>
                    </div>
                </form>
            )}
            <p
                role="status"
                className={notice ? 'text-sm text-admin-positive' : 'sr-only'}
            >
                {notice}
            </p>

            <p className="cms-hint border-t border-admin-line pt-3">
                Create the key in your own{' '}
                <a
                    className="cms-link"
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                >
                    Google AI Studio account
                </a>{' '}
                and set a{' '}
                <a
                    className="cms-link"
                    href="https://docs.cloud.google.com/billing/docs/how-to/budgets"
                    target="_blank"
                    rel="noreferrer"
                >
                    Google Cloud budget alert
                </a>{' '}
                for its project.
            </p>
        </section>
    );
}

function ChatbotPreferences({
    settings,
    defaults,
}: Pick<Props, 'settings' | 'defaults'>) {
    const form = useForm({
        chat_model: settings.chatModel,
        embedding_model: settings.embeddingModel,
        greeting: settings.greeting,
        daily_message_cap: String(settings.dailyMessageCap),
    });

    const chatPresets = [
        ...new Set([defaults.chatModel, 'gemini-3.1-flash-lite']),
    ];

    useEffect(() => {
        if (!form.isDirty) return;

        const beforeUnload = (event: BeforeUnloadEvent) =>
            event.preventDefault();
        window.addEventListener('beforeunload', beforeUnload);

        return () => window.removeEventListener('beforeunload', beforeUnload);
    }, [form.isDirty]);

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.put(settingsUrl, {
            preserveScroll: true,
            onError: (errors) => {
                const fields = {
                    chat_model: 'chatbot-chat-model',
                    embedding_model: 'chatbot-embedding-model',
                    greeting: 'chatbot-greeting',
                    daily_message_cap: 'chatbot-daily-cap',
                };
                const field = (
                    Object.keys(fields) as (keyof typeof fields)[]
                ).find((name) => errors[name]);

                if (field) {
                    requestAnimationFrame(() => {
                        (
                            document.getElementById(
                                `${fields[field]}-custom`,
                            ) ?? document.getElementById(fields[field])
                        )?.focus();
                    });
                }
            },
        });
    }

    return (
        <form
            className="cms-panel"
            aria-labelledby="chatbot-preferences-heading"
            onSubmit={save}
        >
            <div className="space-y-1">
                <h2 id="chatbot-preferences-heading">Chatbot preferences</h2>
                <p className="cms-hint">
                    Choose the models, write the storefront greeting, and set a
                    daily message cap.
                </p>
            </div>

            <fieldset className="grid min-w-0 gap-4" disabled={form.processing}>
                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                    <ModelField
                        id="chatbot-chat-model"
                        label="Chat model"
                        value={form.data.chat_model}
                        presets={chatPresets}
                        help="Generates replies and chooses which tools to use."
                        error={form.errors.chat_model}
                        onChange={(value) => {
                            form.setData('chat_model', value);
                            form.clearErrors('chat_model');
                        }}
                    />
                    <ModelField
                        id="chatbot-embedding-model"
                        label="Embedding model"
                        value={form.data.embedding_model}
                        presets={[defaults.embeddingModel]}
                        help="Matches products and store information. Requires 768-dimensional text retrieval."
                        error={form.errors.embedding_model}
                        onChange={(value) => {
                            form.setData('embedding_model', value);
                            form.clearErrors('embedding_model');
                        }}
                    />
                </div>

                <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,0.47fr)]">
                    <div className="cms-field">
                        <label htmlFor="chatbot-greeting">Greeting</label>
                        <Textarea
                            id="chatbot-greeting"
                            name="greeting"
                            autoComplete="off"
                            value={form.data.greeting}
                            required
                            maxLength={500}
                            rows={2}
                            aria-invalid={Boolean(form.errors.greeting)}
                            aria-describedby={
                                form.errors.greeting
                                    ? 'chatbot-greeting-error'
                                    : undefined
                            }
                            onValueChange={(value) => {
                                form.setData('greeting', value);
                                form.clearErrors('greeting');
                            }}
                        />
                        <FieldError
                            id="chatbot-greeting-error"
                            message={form.errors.greeting}
                        />
                    </div>
                    <div className="cms-field content-start">
                        <label htmlFor="chatbot-daily-cap">
                            Daily message cap
                        </label>
                        <Input
                            id="chatbot-daily-cap"
                            name="daily_message_cap"
                            autoComplete="off"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={2147483647}
                            step={1}
                            required
                            value={form.data.daily_message_cap}
                            aria-invalid={Boolean(
                                form.errors.daily_message_cap,
                            )}
                            aria-describedby={
                                form.errors.daily_message_cap
                                    ? 'chatbot-cap-help chatbot-cap-error'
                                    : 'chatbot-cap-help'
                            }
                            onValueChange={(value) => {
                                form.setData('daily_message_cap', value);
                                form.clearErrors('daily_message_cap');
                            }}
                        />
                        <p id="chatbot-cap-help" className="cms-hint">
                            Total customer messages per day.
                        </p>
                        <FieldError
                            id="chatbot-cap-error"
                            message={form.errors.daily_message_cap}
                        />
                    </div>
                </div>
            </fieldset>

            <div className="cms-actions border-t border-admin-line pt-3">
                <Button
                    type="submit"
                    className="cms-primary min-h-11"
                    disabled={form.processing || !form.isDirty}
                >
                    {form.processing ? 'Saving…' : 'Save preferences'}
                </Button>
                <p role="status" className="text-sm text-admin-positive">
                    {form.recentlySuccessful ? 'Preferences saved.' : ''}
                </p>
            </div>
        </form>
    );
}

function CatalogueIndex({
    keyValidated,
    run,
}: {
    keyValidated: boolean;
    run: ReindexRun | null;
}) {
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string>();
    const active =
        run?.status === 'queued' ||
        run?.status === 'preparing' ||
        run?.status === 'publishing';
    const { start, stop } = usePoll(
        2500,
        {
            only: ['reindexRun'],
            onHttpException: () => false,
            onNetworkError: () => false,
        },
        { autoStart: false },
    );

    useEffect(() => {
        if (active) {
            start();
        } else {
            stop();
        }
    }, [active, start, stop]);

    function reindex() {
        setSubmitting(true);
        setError(undefined);
        router.post(
            `${settingsUrl}/reindex`,
            {},
            {
                preserveScroll: true,
                onError: (errors) => setError(errors.reindex),
                onHttpException: () => {
                    setError('Could not start re-indexing. Try again.');
                    return false;
                },
                onNetworkError: () => {
                    setError('Check your connection and try again.');
                    return false;
                },
                onFinish: () => setSubmitting(false),
            },
        );
    }

    const prepared = embeddingCount.format(run?.prepared ?? 0);
    const total = embeddingCount.format(run?.total ?? 0);
    const progressText = `${prepared} of ${total} embeddings prepared`;
    const statuses = {
        queued: 'Queued. Waiting for the worker…',
        preparing: 'Preparing embeddings…',
        publishing: 'Publishing the rebuilt index…',
        completed: `Re-index complete. ${prepared} ${run?.prepared === 1 ? 'embedding' : 'embeddings'} published.`,
        failed: 'Re-index failed.',
    };

    return (
        <section
            className="cms-panel"
            aria-labelledby="chatbot-catalogue-heading"
        >
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="min-w-0 space-y-1">
                    <h2 id="chatbot-catalogue-heading">Catalogue index</h2>
                    <p id="chatbot-catalogue-help" className="cms-hint">
                        Rebuild search embeddings for products and active store
                        knowledge using the saved model.
                    </p>
                </div>
                <Button
                    type="button"
                    className="cms-primary chatbot-reindex-action"
                    focusableWhenDisabled
                    disabled={!keyValidated || active || submitting}
                    aria-describedby="chatbot-catalogue-help chatbot-catalogue-status"
                    onClick={reindex}
                >
                    {submitting ? 'Queuing…' : 'Re-index catalogue'}
                </Button>
            </div>

            <div
                id="chatbot-catalogue-status"
                role="status"
                aria-atomic="true"
                className="empty:sr-only"
            >
                {run && (
                    <p
                        className={
                            run.status === 'failed'
                                ? 'text-sm font-semibold text-admin-danger'
                                : 'text-sm font-semibold'
                        }
                    >
                        {statuses[run.status]}
                    </p>
                )}
                {run?.error && <p className="cms-hint mt-1">{run.error}</p>}
                {!keyValidated && (
                    <p className="cms-hint">
                        Validate a Gemini API key to re-index.
                    </p>
                )}
            </div>
            {active && run.total > 0 && (
                <Progress
                    aria-label="Catalogue re-index progress"
                    value={run.prepared}
                    max={run.total}
                    getValueLabel={() => progressText}
                    className="chatbot-reindex-progress"
                >
                    <span aria-hidden="true" className="cms-hint tabular-nums">
                        {progressText}
                    </span>
                    <ProgressTrack className="chatbot-reindex-track">
                        <ProgressIndicator className="chatbot-reindex-fill" />
                    </ProgressTrack>
                </Progress>
            )}
            <FieldError id="chatbot-reindex-error" message={error} />
        </section>
    );
}

export default function ChatbotSettings({
    settings,
    defaults,
    reindexRun,
    knowledge,
}: Props) {
    return (
        <div className="cms-admin chatbot-settings mx-auto w-full max-w-[56rem]">
            <Head title="Chatbot settings" />
            <header className="cms-toolbar">
                <div className="space-y-1">
                    <h1>Chatbot settings</h1>
                    <p className="cms-hint">
                        Configure the storefront shopping assistant.
                    </p>
                </div>
                <ChatbotAvailability
                    enabled={settings.enabled}
                    keyValidated={settings.keyValidated}
                />
            </header>
            <GeminiConnection
                maskedKey={settings.maskedKey}
                keyValidated={settings.keyValidated}
            />
            <CatalogueIndex
                keyValidated={settings.keyValidated}
                run={reindexRun}
            />
            <ChatbotKnowledge {...knowledge} />
            <ChatbotPreferences settings={settings} defaults={defaults} />
        </div>
    );
}
