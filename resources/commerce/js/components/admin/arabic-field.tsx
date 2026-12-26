import { Input } from '@ui-sdk/react/input';
import { Textarea } from '@ui-sdk/react/textarea';
import { useId } from 'react';

export const productArabicFields = [
    { name: 'name_ar', label: 'Product name', max: 200 },
    {
        name: 'description_ar',
        label: 'Description',
        max: 16000,
        multiline: true,
    },
    { name: 'badge_ar', label: 'Badge', max: 80 },
    { name: 'flavour_ar', label: 'Flavour', max: 160 },
    {
        name: 'ingredients_ar',
        label: 'Ingredients',
        max: 8000,
        multiline: true,
    },
    { name: 'allergens_ar', label: 'Allergens', max: 3000, multiline: true },
    {
        name: 'nutrition_facts_ar',
        label: 'Nutrition facts',
        max: 8000,
        multiline: true,
    },
    { name: 'shelf_life_ar', label: 'Shelf life', max: 120 },
    { name: 'origin_ar', label: 'Country of origin', max: 200 },
    {
        name: 'storage_instructions_ar',
        label: 'Storage instructions',
        max: 3000,
        multiline: true,
    },
    { name: 'use_cases_ar', label: 'Use cases', max: 1000, multiline: true },
    {
        name: 'search_aliases_ar',
        label: 'Search aliases',
        max: 1000,
        multiline: true,
    },
] as const;

export type ProductArabicField = (typeof productArabicFields)[number]['name'];

export function ArabicField({
    label,
    value,
    onChange,
    error,
    multiline = false,
    maxLength,
    name,
}: {
    label: string;
    value?: string | null;
    onChange?: (value: string) => void;
    error?: string;
    multiline?: boolean;
    maxLength?: number;
    name?: string;
}) {
    const id = useId();
    const Field = multiline ? Textarea : Input;
    return (
        <div className="min-w-0 space-y-1.5">
            <label
                htmlFor={id}
                className="text-admin-ink block text-[13px] font-medium"
            >
                {label} (Arabic)
            </label>
            <Field
                id={id}
                name={name}
                autoComplete="off"
                lang="ar"
                dir="rtl"
                value={onChange ? (value ?? '') : undefined}
                defaultValue={onChange ? undefined : (value ?? '')}
                onChange={
                    onChange
                        ? (event) => onChange(event.target.value)
                        : undefined
                }
                maxLength={maxLength}
                rows={multiline ? 3 : undefined}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? id + '-error' : undefined}
                className="admin-glass-input min-h-11 w-full rounded-xl px-3 py-2 text-sm"
            />
            {error && (
                <p id={id + '-error'} className="text-admin-danger text-sm">
                    {error}
                </p>
            )}
        </div>
    );
}
