import { Input } from '@ui-sdk/react/input';
import { ChoiceDropdown } from '@/components/choice-dropdown';

export const packagingFields = [
    'barcode',
    'retail_unit',
    'units_per_pack',
    'unit_weight_grams',
    'net_weight_grams',
] as const;
export type PackagingField = (typeof packagingFields)[number];
export type SkuPackaging = Partial<
    Record<PackagingField, string | number | null>
>;

const unitOptions = [
    { value: 'piece', label: 'Piece' },
    { value: 'pack', label: 'Retail pack' },
];

const fields = [
    { name: 'barcode', label: 'Barcode', className: 'sm:col-span-3' },
    { name: 'units_per_pack', label: 'Pieces per pack', className: 'sm:col-span-2' },
    { name: 'unit_weight_grams', label: 'Weight per piece (g)', className: 'sm:col-span-2' },
    { name: 'net_weight_grams', label: 'Total net weight (g)', className: 'sm:col-span-2' },
] as const;

const inputClass = 'admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm';
const maxWeightGrams = 1000000;

export function isRetailPack(value: SkuPackaging) {
    return value.retail_unit === 'pack';
}

function isPackQuantity(value: number) {
    return Number.isInteger(value) && value >= 1 && value <= maxWeightGrams;
}

export function retailPackErrors(value: SkuPackaging, prefix: string) {
    const errors: Record<string, string> = {};
    if (!isRetailPack(value)) return errors;

    const count = Number(value.units_per_pack);
    const weight = Number(value.unit_weight_grams);

    if (!isPackQuantity(count)) {
        errors[`${prefix}units_per_pack`] = value.units_per_pack
            ? 'Enter a whole number from 1 to 1,000,000.'
            : 'Enter the number of pieces in the pack.';
    }
    if (!isPackQuantity(weight)) {
        errors[`${prefix}unit_weight_grams`] = value.unit_weight_grams
            ? 'Enter a whole number from 1 to 1,000,000 g.'
            : 'Enter the weight of one piece in grams.';
    } else if (isPackQuantity(count) && count * weight > maxWeightGrams) {
        errors[`${prefix}unit_weight_grams`] = 'The total net weight must be 1,000,000 g or less.';
    }

    return errors;
}

export function SkuPackagingFields({
    prefix,
    value,
    onChange,
    errors,
    errorPrefix = '',
    named = false,
}: {
    prefix: string;
    value: SkuPackaging;
    onChange: (field: PackagingField, value: string) => void;
    errors?: Record<string, string>;
    errorPrefix?: string;
    named?: boolean;
}) {
    const unit = String(value.retail_unit ?? '');
    const unitError = errors?.[`${errorPrefix}retail_unit`];
    const pack = isRetailPack(value);
    const count = Number(value.units_per_pack);
    const weight = Number(value.unit_weight_grams);
    const total = pack && isPackQuantity(count) && isPackQuantity(weight) ? count * weight : null;
    const hint = `${prefix}-net-weight-hint`;
    return (
        <fieldset className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-6">
            <legend className="mb-2 text-sm font-semibold text-admin-ink">Packaging and barcode</legend>
            <div className="min-w-0 space-y-1.5 sm:col-span-3">
                <label
                    htmlFor={`${prefix}-retail_unit`}
                    className="block text-[13px] font-medium text-admin-ink"
                >
                    Sell by
                </label>
                <ChoiceDropdown
                    id={`${prefix}-retail_unit`}
                    label="Sell by"
                    options={unitOptions}
                    searchable={false}
                    value={unit}
                    onChange={(choice) => {
                        onChange('retail_unit', choice);
                        if (choice === 'piece') {
                            onChange('units_per_pack', '');
                            onChange('unit_weight_grams', '');
                            if (total !== null) onChange('net_weight_grams', '');
                        }
                    }}
                    aria-invalid={Boolean(unitError)}
                    aria-describedby={
                        unitError ? `${prefix}-retail_unit-error` : undefined
                    }
                    className={inputClass}
                />
                {named && (
                    <input type="hidden" name="retail_unit" value={unit} />
                )}
                {unitError && (
                    <p
                        id={`${prefix}-retail_unit-error`}
                        role="alert"
                        className="text-sm text-admin-danger"
                    >
                        {unitError}
                    </p>
                )}
            </div>
            {fields.map(({ name, label, className }) => {
                const id = `${prefix}-${name}`;
                const isTotal = name === 'net_weight_grams';
                const isPackQuantityField = name === 'units_per_pack' || name === 'unit_weight_grams';
                const required = pack && isPackQuantityField;
                const readOnly = isTotal && pack;
                const disabled = !pack && isPackQuantityField;
                const error = disabled ? undefined : errors?.[`${errorPrefix}${name}`];
                return (
                    <div
                        key={name}
                        data-packaging-field
                        className={`min-w-0 scroll-my-2 space-y-1.5 ${className}`}
                    >
                        <label
                            htmlFor={id}
                            className="block text-[13px] font-medium text-admin-ink"
                        >
                            {label}{required && <span aria-hidden="true" className="ml-1 text-admin-muted">*</span>}
                        </label>
                        <Input
                            id={id}
                            name={named ? (readOnly ? undefined : name) : `${errorPrefix}${name}`}
                            type={name === 'barcode' ? 'text' : 'number'}
                            maxLength={name === 'barcode' ? 64 : undefined}
                            min={name === 'barcode' ? undefined : 1}
                            max={name === 'barcode' ? undefined : maxWeightGrams}
                            step={name === 'barcode' ? undefined : 1}
                            inputMode={name === 'barcode' ? undefined : 'numeric'}
                            spellCheck={false}
                            autoComplete="off"
                            value={disabled ? '' : String((readOnly ? total : null) ?? value[name] ?? '')}
                            readOnly={readOnly}
                            disabled={disabled}
                            required={required}
                            onValueChange={(next) => onChange(name, next)}
                            aria-invalid={Boolean(error)}
                            aria-describedby={[error && `${id}-error`, isTotal && hint].filter(Boolean).join(' ') || undefined}
                            className={`${inputClass} disabled:opacity-60 read-only:tabular-nums aria-invalid:border-admin-danger`}
                        />
                        {error && (
                            <p
                                id={`${id}-error`}
                                role="alert"
                                className="text-sm text-admin-danger"
                            >
                                {error}
                            </p>
                        )}
                    </div>
                );
            })}
            <p id={hint} className="text-[13px] text-admin-muted sm:col-span-6">
                {pack
                    ? 'Pieces per pack and weight per piece are required. The total is calculated from both.'
                    : 'Enter the net weight of one piece. Choose Retail pack to enter multiple pieces.'}
            </p>
        </fieldset>
    );
}
