import { ChoiceDropdown, type Choice } from '@/components/choice-dropdown';
import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const fieldId = 'product-scent-family';
const noFamily = { value: 'none', label: 'No scent family' };

export function ScentFamilyField({
    value,
    onChange,
    onPendingChange,
    error,
    disabled,
}: {
    value: Choice | null;
    onChange: (choice: Choice | null) => void;
    onPendingChange: (pending: boolean) => void;
    error?: string;
    disabled?: boolean;
}) {
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState('');
    const [pending, setPending] = useState(false);
    const [createError, setCreateError] = useState('');
    const [status, setStatus] = useState('');
    const newButton = useRef<HTMLButtonElement>(null);
    const nameInput = useRef<HTMLInputElement>(null);
    const request = useRef<AbortController | null>(null);

    useEffect(() => () => request.current?.abort(), []);
    useEffect(() => {
        if (creating) nameInput.current?.focus();
    }, [creating]);

    function cancel() {
        setCreating(false);
        setName('');
        setCreateError('');
        newButton.current?.focus();
    }

    async function createFamily() {
        if (request.current || disabled) return;
        if (!name.trim()) {
            setCreateError('Enter a scent family name.');
            nameInput.current?.focus();
            return;
        }

        const controller = new AbortController();
        request.current = controller;
        setPending(true);
        onPendingChange(true);
        setCreateError('');

        try {
            const token = document.cookie
                .split('; ')
                .find((cookie) => cookie.startsWith('XSRF-TOKEN='));
            const response = await fetch('/admin/scent-families', {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    ...(token && {
                        'X-XSRF-TOKEN': decodeURIComponent(
                            token.slice('XSRF-TOKEN='.length),
                        ),
                    }),
                },
                body: JSON.stringify({ name }),
                signal: controller.signal,
            });

            if (!response.ok) {
                if (response.status === 422) {
                    const { errors } = await response.json();
                    setCreateError(
                        errors?.name?.[0] ?? 'Check the scent family name.',
                    );
                } else {
                    setCreateError(
                        'Couldn’t create the scent family. Try again.',
                    );
                }
                return;
            }

            const {
                value: id,
                label,
                created,
            }: Choice & { created: boolean } = await response.json();
            if (controller.signal.aborted) return;
            if (typeof id !== 'string' || typeof label !== 'string')
                throw new Error('Invalid scent family response');
            onChange({ value: id, label });
            setStatus(
                created
                    ? `Created and selected “${label}”.`
                    : `“${label}” already exists and was selected.`,
            );
            setName('');
            setCreating(false);
        } catch {
            if (!controller.signal.aborted)
                setCreateError('Couldn’t create the scent family. Try again.');
        } finally {
            request.current = null;
            if (!controller.signal.aborted) {
                setPending(false);
                onPendingChange(false);
                requestAnimationFrame(() => {
                    (
                        nameInput.current ?? document.getElementById(fieldId)
                    )?.focus();
                });
            }
        }
    }

    return (
        <div className="grid min-w-0 gap-1.5 sm:col-span-2">
            <label
                htmlFor={fieldId}
                className="text-[13px] font-medium text-admin-muted"
            >
                Scent family
            </label>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <ChoiceDropdown
                    id={fieldId}
                    label="Scent family"
                    source="/admin/options/scent-families"
                    filterByLabel
                    options={[noFamily]}
                    value={value?.value ?? noFamily.value}
                    selectedLabel={value?.label ?? noFamily.label}
                    onChange={(_, choice) => {
                        onChange(
                            choice && choice.value !== noFamily.value
                                ? choice
                                : null,
                        );
                        setStatus('');
                    }}
                    aria-invalid={Boolean(error) || undefined}
                    aria-describedby={error ? `${fieldId}-error` : undefined}
                    className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-[13px]"
                    disabled={disabled || pending}
                />
                <button
                    ref={newButton}
                    type="button"
                    aria-controls={`${fieldId}-new`}
                    aria-expanded={creating}
                    className="admin-glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium"
                    disabled={disabled || pending}
                    onClick={() => {
                        if (creating) cancel();
                        else {
                            setStatus('');
                            setCreating(true);
                        }
                    }}
                >
                    <Plus size={15} aria-hidden="true" /> New family
                </button>
            </div>
            {error && (
                <p
                    id={`${fieldId}-error`}
                    className="text-[13px] text-admin-danger"
                    role="alert"
                >
                    {error}
                </p>
            )}
            {status && (
                <p className="text-[13px] text-admin-ink" role="status">
                    {status}
                </p>
            )}
            <div id={`${fieldId}-new`} hidden={!creating}>
                {creating && (
                    <div className="grid min-w-0 gap-2 rounded-xl border border-[var(--border-subtle)] p-3">
                        <label
                            htmlFor={`${fieldId}-name`}
                            className="text-[13px] font-medium text-admin-ink"
                        >
                            New scent family name
                        </label>
                        <input
                            ref={nameInput}
                            id={`${fieldId}-name`}
                            type="text"
                            autoComplete="off"
                            maxLength={120}
                            value={name}
                            disabled={pending || disabled}
                            aria-invalid={Boolean(createError) || undefined}
                            aria-describedby={
                                createError
                                    ? `${fieldId}-name-error`
                                    : undefined
                            }
                            onChange={(event) => {
                                setName(event.target.value);
                                setCreateError('');
                            }}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    event.preventDefault();
                                    if (!event.nativeEvent.isComposing)
                                        void createFamily();
                                } else if (event.key === 'Escape') {
                                    event.stopPropagation();
                                    cancel();
                                }
                            }}
                            className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-base sm:text-[13px]"
                        />
                        {createError && (
                            <p
                                id={`${fieldId}-name-error`}
                                className="text-[13px] text-admin-danger"
                                role="alert"
                            >
                                {createError}
                            </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                className="admin-btn-primary min-h-11 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-60"
                                disabled={pending || disabled}
                                onClick={createFamily}
                            >
                                {pending ? 'Creating…' : 'Create family'}
                            </button>
                            <button
                                type="button"
                                className="admin-glass-pill min-h-11 rounded-xl px-3 text-[13px] font-medium"
                                disabled={pending}
                                onClick={cancel}
                            >
                                Cancel <span className="sr-only">new family</span>
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
