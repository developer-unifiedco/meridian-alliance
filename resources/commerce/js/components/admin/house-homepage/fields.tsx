import { ImagePlus, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ChoiceDropdown, type Choice } from '@/components/choice-dropdown';

export const secondaryButton =
    'admin-glass-pill inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium text-admin-ink disabled:opacity-45';

export const fieldClass =
    'admin-glass-input min-h-11 w-full scroll-mt-32 rounded-lg px-3 py-2 text-sm aria-invalid:border-admin-danger';

const labelClass = 'block text-sm font-medium text-admin-ink';

export function FieldError({ id, error }: { id: string; error?: string }) {
    return error ? (
        <p id={id + '-error'} className="mt-1 text-sm text-admin-danger">
            {error}
        </p>
    ) : null;
}

type TextProps = {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    fallback?: string;
    error?: string;
    multiline?: boolean;
    link?: boolean;
};

export function TextField({
    id,
    label,
    value,
    onChange,
    fallback,
    error,
    multiline,
    link,
}: TextProps) {
    const input = {
        id,
        name: id,
        value,
        placeholder: fallback || undefined,
        autoComplete: 'off',
        spellCheck: !link,
        'aria-invalid': !!error,
        'aria-describedby': error ? id + '-error' : undefined,
        className: fieldClass,
    };

    return (
        <div className={multiline ? 'sm:col-span-2' : undefined}>
            <label htmlFor={id} className={labelClass}>
                {label}
            </label>
            <div className="mt-1.5">
                {multiline ? (
                    <textarea
                        {...input}
                        rows={3}
                        maxLength={500}
                        onChange={(event) => onChange(event.target.value)}
                    />
                ) : (
                    <input
                        {...input}
                        maxLength={link ? 400 : 180}
                        onChange={(event) => onChange(event.target.value)}
                    />
                )}
            </div>
            <FieldError id={id} error={error} />
        </div>
    );
}

export function ImageField({
    id,
    label,
    value,
    file,
    onUpload,
    onReset,
    resetLabel,
    fallbackPreview,
    inline = false,
    error,
}: {
    id: string;
    label: string;
    value: string;
    file?: File;
    onUpload: (file: File) => void;
    onReset?: () => void;
    resetLabel?: string;
    fallbackPreview?: React.ReactNode;
    inline?: boolean;
    error?: string;
}) {
    const [preview, setPreview] = useState('');
    useEffect(() => {
        if (!file) {
            setPreview('');
            return;
        }
        const url = URL.createObjectURL(file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);

    const src = file ? preview : value;
    return (
        <div
            className={
                inline
                    ? 'grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1'
                    : 'min-w-0'
            }
        >
            <label
                htmlFor={id}
                className={inline ? labelClass + ' col-start-2 row-start-1 self-end' : labelClass}
            >
                {label}
            </label>
            <div className={inline ? 'contents' : 'mt-1.5 flex items-center gap-3'}>
                <div
                    className={`flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-admin-line bg-admin-ink/5 ${inline ? 'col-start-1 row-span-2 row-start-1' : ''}`}
                >
                    {src ? (
                        <img
                            src={src}
                            alt=""
                            width={56}
                            height={56}
                            loading="lazy"
                            className="size-full object-contain"
                        />
                    ) : fallbackPreview ?? (
                        <ImagePlus
                            aria-hidden="true"
                            className="size-4 text-admin-muted"
                        />
                    )}
                </div>
                <div
                    className={
                        inline
                            ? 'col-start-2 row-start-2 flex flex-wrap items-center gap-x-2 self-start'
                            : 'flex flex-wrap items-center gap-2'
                    }
                >
                    <label
                        className={`focus-field relative cursor-pointer ${secondaryButton}`}
                    >
                        <Upload aria-hidden="true" className="size-4" />
                        {src || fallbackPreview ? 'Replace' : 'Upload'}
                        <input
                            id={id}
                            name={id}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            aria-label={label}
                            aria-invalid={!!error}
                            aria-describedby={error ? id + '-error' : undefined}
                            className="absolute inset-0 size-full cursor-pointer opacity-0"
                            onChange={(event) => {
                                const selected = event.currentTarget.files?.[0];
                                if (selected) onUpload(selected);
                                event.currentTarget.value = '';
                            }}
                        />
                    </label>
                    {onReset && (
                        <button
                            type="button"
                            aria-label={inline ? 'Restore ' + label.toLowerCase() + ' to preset' : undefined}
                            onClick={onReset}
                            className="min-h-10 rounded-md px-1.5 text-sm text-admin-muted hover:text-admin-ink hover:underline"
                        >
                            {resetLabel}
                        </button>
                    )}
                </div>
            </div>
            {error && (
                <div className={inline ? 'col-span-full' : 'contents'}>
                    <FieldError id={id} error={error} />
                </div>
            )}
        </div>
    );
}

export function ProductField({
    id,
    label,
    value,
    options,
    change,
    error,
}: {
    id: string;
    label: string;
    value: string | string[];
    options: Choice[];
    change: (value: string | string[]) => void;
    error?: string;
}) {
    const props = {
        id,
        label,
        options,
        className: fieldClass,
        'aria-invalid': !!error,
        'aria-describedby': error ? id + '-error' : undefined,
    };
    return (
        <div>
            <label htmlFor={id} className={labelClass}>
                {label}
            </label>
            <div className="mt-1.5">
                {Array.isArray(value) ? (
                    <ChoiceDropdown
                        {...props}
                        multiple
                        value={value}
                        onChange={change}
                    />
                ) : (
                    <ChoiceDropdown
                        {...props}
                        value={value}
                        onChange={change}
                    />
                )}
            </div>
            <FieldError id={id} error={error} />
        </div>
    );
}
