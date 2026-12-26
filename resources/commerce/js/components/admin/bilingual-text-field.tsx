import { ArabicField } from '@/components/admin/arabic-field';
import { Input } from '@ui-sdk/react/input';
import { Textarea } from '@ui-sdk/react/textarea';
import { useId } from 'react';

type TextField = {
    name: string;
    label: string;
    value?: string | null;
    maxLength?: number;
    error?: string;
    onChange: (value: string) => void;
};

export function BilingualTextPair({
    english,
    arabic,
    multiline = false,
    required = false,
    hint,
}: {
    english: TextField;
    arabic: TextField;
    multiline?: boolean;
    required?: boolean;
    hint?: string;
}) {
    const id = useId();
    const Control = multiline ? Textarea : Input;

    return (
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
            <div className="min-w-0 space-y-1.5">
                <label
                    htmlFor={id}
                    className="text-admin-ink block text-[13px] font-medium"
                >
                    {english.label} (English){required && ' *'}
                </label>
                <Control
                    id={id}
                    name={english.name}
                    lang="en"
                    dir="ltr"
                    autoComplete="off"
                    required={required}
                    value={english.value ?? ''}
                    onValueChange={english.onChange}
                    maxLength={english.maxLength}
                    rows={multiline ? 3 : undefined}
                    aria-invalid={Boolean(english.error)}
                    aria-describedby={
                        [hint && id + '-hint', english.error && id + '-error']
                            .filter(Boolean)
                            .join(' ') || undefined
                    }
                    className="admin-glass-input min-h-11 w-full rounded-xl px-3 py-2 text-sm"
                />
                {hint && (
                    <p id={id + '-hint'} className="text-admin-muted text-xs">
                        {hint}
                    </p>
                )}
                {english.error && (
                    <p id={id + '-error'} className="text-admin-danger text-sm">
                        {english.error}
                    </p>
                )}
            </div>
            <ArabicField {...arabic} multiline={multiline} />
        </div>
    );
}
