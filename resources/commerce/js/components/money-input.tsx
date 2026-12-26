import { useState, type ComponentProps } from 'react';
import { formatMoneyInput, isValidMoneyInput } from '@/lib/money';

type Props = Omit<
    ComponentProps<'input'>,
    'type' | 'value' | 'onChange' | 'step' | 'inputMode'
> & {
    value: string;
    onValueChange: (value: string) => void;
};

export function MoneyInput({ value, onValueChange, onBlur, ...props }: Props) {
    // Keep stored precision until the user edits the amount.
    const [draft, setDraft] = useState<string | null>(null);

    return (
        <input
            {...props}
            type="number"
            inputMode="decimal"
            step="0.01"
            value={draft === value ? draft : formatMoneyInput(value)}
            onChange={(event) => {
                const next = event.target.value;
                if (isValidMoneyInput(next)) {
                    setDraft(next);
                    onValueChange(next);
                }
            }}
            onBlur={(event) => {
                setDraft(null);
                onBlur?.(event);
            }}
        />
    );
}
