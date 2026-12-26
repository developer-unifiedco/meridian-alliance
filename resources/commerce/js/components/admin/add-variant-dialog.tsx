import { ArabicField } from '@/components/admin/arabic-field';
import { Form } from '@inertiajs/react';
import * as Dialog from '@radix-ui/react-dialog';
import { LoaderCircle, Plus, X } from 'lucide-react';
import { useRef, useState, type ComponentProps } from 'react';
import { toast } from 'sonner';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import {
    CountryPriceFields,
    type PricingCountry,
} from '@/components/admin/country-price-fields';
import {
    SkuPackagingFields,
    type SkuPackaging,
} from '@/components/admin/sku-packaging-fields';

const inputClass =
    'admin-glass-input h-10 w-full rounded-xl px-3 text-sm font-medium';
const buttonClass =
    'admin-glass-pill inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-admin-ink disabled:opacity-50';

function VariantInput({
    label,
    name,
    error,
    ...props
}: ComponentProps<'input'> & { label: string; name: string; error?: string }) {
    return (
        <div>
            <label
                htmlFor={`new-variant-${name}`}
                className="mb-1.5 block text-sm font-medium text-admin-muted"
            >
                {label}
            </label>
            <input
                {...props}
                id={`new-variant-${name}`}
                name={name}
                autoComplete="off"
                className={inputClass}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `error-${name}` : undefined}
            />
            {error && (
                <p
                    id={`error-${name}`}
                    role="alert"
                    className="mt-1 text-sm text-admin-danger"
                >
                    {error}
                </p>
            )}
        </div>
    );
}

function VariantChoice({
    label,
    name,
    initial,
    choices,
    disabled,
}: {
    label: string;
    name: string;
    initial: boolean;
    choices: [string, string];
    disabled?: boolean;
}) {
    const [value, setValue] = useState(initial ? '1' : '0');
    return (
        <div>
            <label
                htmlFor={`new-variant-${name}`}
                className="mb-1.5 block text-sm font-medium text-admin-muted"
            >
                {label}
            </label>
            <ChoiceDropdown
                label={label}
                id={`new-variant-${name}`}
                value={value}
                onChange={setValue}
                disabled={disabled}
                options={choices.map((label, i) => ({
                    value: String(i),
                    label,
                }))}
                className={inputClass}
            />
            <input type="hidden" name={name} value={value} />
        </div>
    );
}

export function AddVariantDialog({
    productId,
    pricingCountries,
    firstVariant,
    disabled,
    onDefaultCreated,
}: {
    productId: number;
    pricingCountries: PricingCountry[];
    firstVariant: boolean;
    disabled: boolean;
    onDefaultCreated: () => void;
}) {
    const [open, setOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [packaging, setPackaging] = useState<SkuPackaging>({
        retail_unit: 'piece',
    });
    const creatingDefault = useRef(false);

    return (
        <Dialog.Root
            open={open}
            onOpenChange={(next) => {
                if (!submitting) {
                    if (next) setPackaging({ retail_unit: 'piece' });
                    setOpen(next);
                }
            }}
        >
            <Dialog.Trigger asChild>
                <button
                    type="button"
                    disabled={disabled}
                    className={buttonClass}
                >
                    <Plus aria-hidden="true" className="size-4" />
                    Add variant
                </button>
            </Dialog.Trigger>
            <Dialog.Portal>
                <Dialog.Overlay className="admin-modal-backdrop motion-reduce:animate-none!">
                    <Dialog.Content
                        aria-describedby={undefined}
                        onEscapeKeyDown={(event) => {
                            if (
                                event.target instanceof Element &&
                                event.target.closest('.choice-popup')
                            ) {
                                event.preventDefault();
                            }
                        }}
                        onOpenAutoFocus={(event) => {
                            event.preventDefault();
                            document
                                .getElementById('new-variant-name')
                                ?.focus();
                        }}
                        className="admin-glass-dialog w-full max-w-lg overflow-hidden motion-reduce:animate-none!"
                    >
                        <div className="admin-dialog-head flex items-center justify-between gap-3 border-b border-admin-line px-5 py-3.5">
                            <Dialog.Title className="text-base font-semibold">
                                Add variant
                            </Dialog.Title>
                            <Dialog.Close
                                aria-label="Close modal"
                                disabled={submitting}
                                className="admin-glass-pill grid size-9 cursor-pointer place-items-center rounded-full"
                            >
                                <X aria-hidden="true" className="size-4" />
                            </Dialog.Close>
                        </div>
                        <Form
                            action={`/admin/products/${productId}/variants`}
                            method="post"
                            options={{ preserveScroll: true }}
                            onBefore={(visit) => {
                                creatingDefault.current =
                                    !(visit.data instanceof FormData) &&
                                    visit.data.is_default === '1';
                            }}
                            onStart={() => setSubmitting(true)}
                            onError={() => {
                                requestAnimationFrame(() =>
                                    document
                                        .querySelector<HTMLElement>(
                                            '#new-variant-fields [aria-invalid="true"]',
                                        )
                                        ?.focus(),
                                );
                            }}
                            onSuccess={() => {
                                if (creatingDefault.current) onDefaultCreated();
                                setOpen(false);
                                toast.success('Variant added');
                            }}
                            onFinish={() => setSubmitting(false)}
                        >
                            {({ errors, processing }) => (
                                <>
                                    <fieldset
                                        id="new-variant-fields"
                                        disabled={processing}
                                        className="grid max-h-[calc(88dvh-9rem)] grid-cols-1 gap-4 overflow-y-auto overscroll-contain px-5 py-4 sm:grid-cols-2"
                                    >
                                        <VariantInput
                                            label="Variant name"
                                            name="name"
                                            placeholder="500 g pack…"
                                            required
                                            maxLength={150}
                                            error={errors.name}
                                        />
                                        <ArabicField label="Variant name" name="name_ar" maxLength={150} error={errors.name_ar} />
                                        <VariantInput
                                            label="SKU"
                                            name="sku"
                                            placeholder="MA-M048…"
                                            required
                                            spellCheck={false}
                                            maxLength={64}
                                            error={errors.sku}
                                        />
                                        <input
                                            type="hidden"
                                            name="price"
                                            value="0"
                                        />
                                        <VariantChoice
                                            label="Status"
                                            name="is_active"
                                            initial
                                            choices={['Hidden', 'Active']}
                                            disabled={processing}
                                        />
                                        <VariantChoice
                                            label="Default variant"
                                            name="is_default"
                                            initial={firstVariant}
                                            choices={['No', 'Yes']}
                                            disabled={
                                                firstVariant || processing
                                            }
                                        />
                                        <div className="sm:col-span-2">
                                            <CountryPriceFields
                                                countries={pricingCountries}
                                                errors={errors}
                                            />
                                        </div>
                                        <div className="sm:col-span-2">
                                            <SkuPackagingFields
                                                prefix="new-variant"
                                                named
                                                value={packaging}
                                                onChange={(field, value) =>
                                                    setPackaging(
                                                        (previous) => ({
                                                            ...previous,
                                                            [field]: value,
                                                        }),
                                                    )
                                                }
                                                errors={errors}
                                            />
                                        </div>
                                    </fieldset>
                                    <div className="flex justify-end gap-2 border-t border-admin-line px-5 py-3.5">
                                        <Dialog.Close
                                            type="button"
                                            disabled={processing}
                                            className={buttonClass}
                                        >
                                            Cancel
                                        </Dialog.Close>
                                        <button
                                            type="submit"
                                            disabled={processing}
                                            className="admin-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-admin-accent px-4 text-[13px] font-semibold text-admin-on-accent hover:brightness-105 disabled:opacity-60"
                                        >
                                            {processing && (
                                                <LoaderCircle
                                                    aria-hidden="true"
                                                    className="size-4 animate-spin motion-reduce:animate-none"
                                                />
                                            )}
                                            {processing
                                                ? 'Adding…'
                                                : 'Add variant'}
                                        </button>
                                    </div>
                                </>
                            )}
                        </Form>
                    </Dialog.Content>
                </Dialog.Overlay>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
