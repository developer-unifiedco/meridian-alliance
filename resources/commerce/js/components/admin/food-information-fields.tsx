import {
    ArabicField,
    type ProductArabicField,
} from '@/components/admin/arabic-field';
import { BilingualTextPair } from '@/components/admin/bilingual-text-field';
import { ChoiceDropdown, type Choice } from '@/components/choice-dropdown';

const fields = [
    { name: 'flavour', label: 'Flavour', max: 160, multiline: false },
    { name: 'ingredients', label: 'Ingredients', max: 8000, multiline: true },
    { name: 'allergens', label: 'Allergens', max: 3000, multiline: true },
    {
        name: 'nutrition_facts',
        label: 'Nutrition facts',
        max: 8000,
        multiline: true,
    },
    {
        name: 'storage_instructions',
        label: 'Storage instructions',
        max: 3000,
        multiline: true,
    },
    { name: 'shelf_life', label: 'Shelf life', max: 120, multiline: false },
] as const;

type FoodTextField = (typeof fields)[number]['name'];
type FoodField = FoodTextField | 'origin_country_code';
export type FoodInformation = Partial<Record<FoodField, string | null>>;
export const foodFieldNames: readonly FoodField[] = [
    ...fields.map(({ name }) => name),
    'origin_country_code',
];

export function FoodInformationFields({
    value,
    onChange,
    arabic,
    onArabicChange,
    origins,
    errors,
}: {
    value: FoodInformation;
    onChange: (field: FoodField, next: string) => void;
    arabic: Partial<Record<ProductArabicField, string>>;
    onArabicChange: (field: ProductArabicField, next: string) => void;
    origins: Choice[];
    errors: Record<string, string | undefined>;
}) {
    const originError = errors.origin_country_code;
    return (
        <div className="space-y-4">
            {fields.map(({ name, label, max, multiline }) => {
                const arabicName = `${name}_ar` as const;
                return (
                    <BilingualTextPair
                        key={name}
                        english={{
                            name,
                            label,
                            value: value[name],
                            maxLength: max,
                            error: errors[name],
                            onChange: (next) => onChange(name, next),
                        }}
                        arabic={{
                            name: arabicName,
                            label,
                            value: arabic[arabicName],
                            maxLength: max,
                            error: errors[arabicName],
                            onChange: (next) =>
                                onArabicChange(arabicName, next),
                        }}
                        multiline={multiline}
                        hint={
                            name === 'nutrition_facts'
                                ? 'Include the basis on the label, such as per 100 g or per serving.'
                                : undefined
                        }
                    />
                );
            })}
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
                <div className="min-w-0 space-y-1.5">
                    <label
                        htmlFor="product-origin"
                        className="text-admin-ink block text-[13px] font-medium"
                    >
                        Country of origin
                    </label>
                    <ChoiceDropdown
                        id="product-origin"
                        label="Country of origin"
                        options={[
                            { value: 'unspecified', label: 'Unspecified' },
                            ...origins,
                        ]}
                        value={value.origin_country_code || 'unspecified'}
                        onChange={(next) =>
                            onChange(
                                'origin_country_code',
                                next === 'unspecified' ? '' : next,
                            )
                        }
                        className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                        aria-invalid={Boolean(originError)}
                        aria-describedby={
                            originError ? 'product-origin-error' : undefined
                        }
                    />
                    {originError && (
                        <p
                            id="product-origin-error"
                            className="text-admin-danger text-sm"
                        >
                            {originError}
                        </p>
                    )}
                </div>
                <ArabicField
                    name="origin_ar"
                    label="Country of origin"
                    value={arabic.origin_ar}
                    maxLength={200}
                    onChange={(next) => onArabicChange('origin_ar', next)}
                    error={errors.origin_ar}
                />
            </div>
        </div>
    );
}
