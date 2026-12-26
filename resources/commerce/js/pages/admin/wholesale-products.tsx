import { AdminModal } from '@/components/admin/admin-modal';
import { ArabicField, type ProductArabicField } from '@/components/admin/arabic-field';
import {
    FoodInformationFields,
    foodFieldNames,
    type FoodInformation,
} from '@/components/admin/food-information-fields';
import {
    ProductPagination,
    type ProductPaginationData,
} from '@/components/admin/product-pagination';
import { ProductIdentity } from '@/components/admin/product-identity';
import {
    productCover,
    ProductGalleryEditor,
    type ImageMode,
    type ImageUpload,
    type ImageUploadLimits,
    type ProductImage,
} from '@/components/admin/product-images';
import {
    productListActionClass,
    productListClass,
    productListFilterClass,
    productListHeadClass,
    productListPrimaryClass,
    productListRowClass,
    productListRowsClass,
    ProductListSearch,
    ProductListStatus,
    productListToolbarClass,
} from '@/components/admin/product-list';
import { ProductWizardSteps } from '@/components/admin/product-wizard-steps';
import { ChoiceDropdown, choicesFromLabels, type Choice } from '@/components/choice-dropdown';
import { Head, router, useForm } from '@inertiajs/react';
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
import { Textarea } from '@ui-sdk/react/textarea';
import {
    ArrowUpRight,
    ChevronLeft,
    ChevronRight,
    PackageOpen,
    Pencil,
    Plus,
    RotateCcw,
    Trash2,
    X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { toast } from 'sonner';

type WholesaleVariant = {
    id: number;
    sku: string;
    carton_size: number;
    unit: string;
    net_weight_grams: number | null;
    is_active: boolean;
    pack: string;
};

type CartonFields = {
    key: number;
    id: number | null;
    sku: string;
    carton_size: string;
    unit: string;
    net_weight_grams: string;
    is_active: boolean;
    images: ImageUpload[];
};

type WholesaleProduct = {
    id: number;
    name: string;
    name_ar: string | null;
    brand: string;
    brand_ar: string | null;
    category: string;
    category_ar: string | null;
    description: string | null;
    description_ar: string | null;
    is_active: boolean;
    image_mode: ImageMode;
    attachments: ProductImage[];
    variants: WholesaleVariant[];
    food_information: (FoodInformation & Partial<Record<ProductArabicField, string | null>>) | null;
};

type Props = {
    products: ProductPaginationData & { data: WholesaleProduct[] };
    filters: { search: string; status: string };
    originOptions: Choice[];
    imageUploadLimits: ImageUploadLimits;
};

const route = '/admin/wholesale-products';
const statusOptions = choicesFromLabels({
    all: 'All statuses',
    published: 'Published',
    hidden: 'Hidden',
});
const cartonAvailability = choicesFromLabels({ available: 'Available', hidden: 'Hidden' });
const unitOptions = choicesFromLabels({ pack: 'Packs', piece: 'Pieces' });
const fieldClass = 'admin-glass-input min-h-11 w-full rounded-xl px-3 py-2 text-sm';
const primary =
    'admin-btn-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60';
const secondary =
    'admin-glass-pill inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-admin-ink';
const labelClass = 'block text-[13px] font-medium text-admin-ink';
const identityFields = [
    { name: 'name', label: 'Product name', maxLength: 255 },
    { name: 'brand', label: 'Brand', maxLength: 120 },
    { name: 'category', label: 'Catalogue category', maxLength: 120 },
] as const;

function productFields(product: WholesaleProduct | null) {
    const food: Partial<Record<keyof FoodInformation | ProductArabicField, string>> =
        Object.fromEntries(
            Object.entries(product?.food_information ?? {}).map(([name, value]) => [
                name,
                value ?? '',
            ]),
        );
    return {
        ...food,
        name: product?.name ?? '',
        brand: product?.brand ?? '',
        category: product?.category ?? '',
        name_ar: product?.name_ar ?? '',
        brand_ar: product?.brand_ar ?? '',
        category_ar: product?.category_ar ?? '',
        description: product?.description ?? '',
        description_ar: product?.description_ar ?? '',
        variants: product?.variants.map((variant, key) => cartonFields(key, variant)) ?? [
            cartonFields(0),
        ],
        is_active: product?.is_active ?? false,
        image_mode: product?.image_mode ?? ('shared' as const),
        shared_images: [] as ImageUpload[],
        removed_images: [] as number[],
    };
}

const wizardSteps = [
    { id: 'details', label: 'Details', title: 'Product details' },
    { id: 'food', label: 'Food info', title: 'Food information' },
    { id: 'cartons', label: 'Cartons', title: 'Carton variants' },
    { id: 'photo', label: 'Photos', title: 'Product photos' },
    { id: 'visibility', label: 'Visibility', title: 'Catalogue visibility' },
] as const;

type WizardStep = (typeof wizardSteps)[number]['id'];
type ErrorMap = Record<string, string | undefined>;

function cartonFields(key: number, variant?: WholesaleVariant): CartonFields {
    return {
        key,
        id: variant?.id ?? null,
        sku: variant?.sku ?? '',
        carton_size: variant ? String(variant.carton_size) : '',
        unit: variant?.unit ?? 'pack',
        net_weight_grams: String(variant?.net_weight_grams ?? ''),
        is_active: variant?.is_active ?? true,
        images: [],
    };
}

function stepForField(field: string): WizardStep {
    if (/^(image_mode|shared_images|removed_images|variants\.\d+\.images)(\.|$)/.test(field)) return 'photo';
    if (field === 'variants' || field.startsWith('variants.')) return 'cartons';
    if (field === 'is_active') return 'visibility';
    if (
        field === 'origin_ar' ||
        foodFieldNames.some((name) => field === name || field === `${name}_ar`)
    )
        return 'food';
    return 'details';
}

function validateStep(
    step: WizardStep,
    data: ReturnType<typeof productFields>,
): Record<string, string> {
    const errors: Record<string, string> = {};
    if (step === 'details') {
        for (const { name, label } of identityFields) {
            if (!data[name].trim()) errors[name] = `Enter the ${label.toLowerCase()}.`;
        }
    }
    if (step === 'cartons') {
        const seen = new Set<string>();
        for (const [index, variant] of data.variants.entries()) {
            const field = `variants.${index}`;
            const sku = variant.sku.trim().toUpperCase();
            if (!sku) errors[`${field}.sku`] = 'Enter a wholesale SKU.';
            else if (seen.has(sku))
                errors[`${field}.sku`] = 'Use a different SKU for each carton variant.';
            seen.add(sku);

            for (const name of ['carton_size', 'net_weight_grams'] as const) {
                const value = Number(variant[name]);
                if (name === 'net_weight_grams' && !variant[name]) continue;
                if (!Number.isInteger(value) || value < 1 || value > 1000000) {
                    const unit = name === 'carton_size' ? 'Units per carton' : 'Grams per unit';
                    errors[`${field}.${name}`] =
                        `${unit} must be a whole number from 1 to 1,000,000.`;
                }
            }
        }
    }
    if (
        step === 'visibility' &&
        data.is_active &&
        !data.variants.some(({ is_active }) => is_active)
    ) {
        errors.is_active = 'Make at least one carton available before publishing this product.';
    }
    return errors;
}

function WholesaleEditor({
    product,
    origins,
    imageUploadLimits,
    onClose,
}: {
    product: WholesaleProduct | null;
    origins: Choice[];
    imageUploadLimits: ImageUploadLimits;
    onClose: () => void;
}) {
    const form = useForm(productFields(product));
    const [step, setStep] = useState<WizardStep>('details');
    const [errors, setErrors] = useState<ErrorMap>({});
    const [removed, setRemoved] = useState<{ index: number; variant: CartonFields } | null>(null);
    const sequence = useRef(product?.variants.length ?? 1);
    const formRef = useRef<HTMLFormElement>(null);
    const focus = useRef<'heading' | 'error' | 'variant' | 'add'>(null);
    const formId = useId();
    const stepHeadingId = `${formId}-heading`;
    const stepIndex = wizardSteps.findIndex(({ id }) => id === step);
    const next = wizardSteps[stepIndex + 1];
    const title = product ? `Edit ${product.name}` : 'Add wholesale product';
    const stepError = Object.entries(errors).find(
        ([field, message]) => message && stepForField(field) === step,
    )?.[1];

    useEffect(() => {
        const body = formRef.current;
        const intent = focus.current;
        if (!body || !intent) return;
        focus.current = null;
        if (intent === 'heading' || intent === 'error') body.scrollTop = 0;
        const invalid =
            intent === 'error' ? body.querySelector<HTMLElement>('[aria-invalid="true"]') : null;
        const cartons = body.querySelectorAll<HTMLElement>('[data-carton-sku]');
        const target =
            (intent === 'variant' ? cartons[cartons.length - 1] : null) ??
            (intent === 'add' ? body.querySelector<HTMLElement>('[data-add-carton]') : null) ??
            invalid ??
            body.querySelector<HTMLElement>('h3');
        const section = target?.closest('details');
        if (section) section.open = true;
        target?.focus({ preventScroll: true });
        if (intent !== 'heading') target?.scrollIntoView({ block: 'nearest' });
    }, [step, errors, form.data.variants.length]);

    function setText(name: string, value: string) {
        form.setData((data) => ({ ...data, [name]: value }));
        clearError(name);
    }

    function clearError(name: string) {
        setErrors((current) => (current[name] ? { ...current, [name]: undefined } : current));
    }

    function clearPhotoErrors() {
        setErrors((current) => Object.fromEntries(
            Object.entries(current).filter(([field]) => stepForField(field) !== 'photo'),
        ));
    }

    function updateCarton<Key extends keyof CartonFields>(
        index: number,
        field: Key,
        value: CartonFields[Key],
    ) {
        form.setData(
            'variants',
            form.data.variants.map((variant, i) =>
                i === index ? { ...variant, [field]: value } : variant,
            ),
        );
        clearError(`variants.${index}.${field}`);
        if (field === 'is_active') clearError('is_active');
    }

    function changeCartons(variants: CartonFields[], intent: 'add' | 'variant') {
        focus.current = intent;
        form.setData('variants', variants);
        setErrors((current) =>
            Object.fromEntries(
                Object.entries(current).filter(([field]) => field !== 'variants' && !field.startsWith('variants.')),
            ),
        );
    }

    function showStep(id: WizardStep, intent: 'heading' | 'error' = 'heading') {
        focus.current = intent;
        setStep(id);
    }

    function checkSteps(indices: (typeof wizardSteps)[number][]) {
        for (const { id } of indices) {
            const invalid = validateStep(id, form.data);
            if (Object.keys(invalid).length === 0) continue;
            setErrors((current) => ({ ...current, ...invalid }));
            showStep(id, 'error');
            return false;
        }
        return true;
    }

    function goToStep(index: number) {
        if (index === stepIndex) return;
        if (checkSteps(wizardSteps.slice(stepIndex, index))) showStep(wizardSteps[index].id);
    }

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (next) {
            goToStep(stepIndex + 1);
            return;
        }
        if (!checkSteps([...wizardSteps])) return;

        form.transform(({ variants, shared_images, ...data }) => ({
            ...data,
            shared_images: shared_images.map(({ file }) => file),
            variants: variants.map(({ key, images, ...variant }) => ({
                ...variant,
                images: images.map(({ file }) => file),
            })),
            ...(product ? { _method: 'PUT' } : {}),
        }));
        form.post(product ? `${route}/${product.id}` : route, {
            forceFormData: true,
            preserveScroll: true,
            onError: (serverErrors) => {
                setErrors(serverErrors);
                const field = Object.keys(serverErrors)[0];
                if (field) showStep(stepForField(field), 'error');
            },
            onSuccess: () => {
                toast.success(product ? 'Wholesale product saved.' : 'Wholesale product added.');
                onClose();
            },
        });
    }

    const close = () => {
        if (!form.processing) onClose();
    };

    return (
        <AdminModal
            open
            onClose={close}
            ariaLabel={title}
            maxWidthClass="max-w-4xl"
            className="h-[min(46rem,94dvh)]! max-h-[94dvh]!"
            closeOnOutsidePress={false}
        >
            <header className="admin-dialog-head flex shrink-0 items-center justify-between gap-3 border-b border-admin-line px-4 py-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="admin-dialog-icon admin-glass-pill hidden size-8 shrink-0 items-center justify-center rounded-lg sm:flex">
                        <PackageOpen aria-hidden="true" className="size-4 text-admin-muted" />
                    </span>
                    <h2 className="truncate text-base font-semibold text-admin-ink">{title}</h2>
                </div>
                <Button
                    type="button"
                    className="admin-dialog-close admin-glass-pill shrink-0"
                    onClick={close}
                    disabled={form.processing}
                    aria-label="Close wholesale product wizard"
                >
                    <X aria-hidden="true" className="size-4" />
                </Button>
            </header>
            <ProductWizardSteps
                steps={wizardSteps}
                current={step}
                onChange={goToStep}
                disabled={form.processing}
                label="Wholesale product steps"
            />
            <form
                ref={formRef}
                id={formId}
                onSubmit={save}
                noValidate
                aria-busy={form.processing}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5"
            >
                <h3 id={stepHeadingId} tabIndex={-1} className="mb-4 text-lg font-semibold text-admin-ink">
                    {wizardSteps[stepIndex].title}
                </h3>
                {stepError && (
                    <p
                        role="alert"
                        className="mb-4 rounded-lg border border-admin-danger/40 px-3 py-2 text-sm text-admin-danger"
                    >
                        {stepError}
                    </p>
                )}
                <fieldset disabled={form.processing} className="min-w-0 space-y-4">
                    {step === 'details' && (
                        <>
                            <div className="grid gap-4 sm:grid-cols-2">
                                {identityFields.map(({ name, label, maxLength }) => (
                                    <TextField
                                        key={name}
                                        name={name}
                                        label={label}
                                        maxLength={maxLength}
                                        required
                                        value={form.data[name]}
                                        onChange={(value) => setText(name, value)}
                                        error={errors[name]}
                                    />
                                ))}
                                <div className="sm:col-span-2">
                                    <TextField
                                        name="description"
                                        label="Description"
                                        maxLength={16000}
                                        multiline
                                        value={form.data.description}
                                        onChange={(value) => setText('description', value)}
                                        error={errors.description}
                                    />
                                </div>
                            </div>
                            <fieldset className="min-w-0 border-t border-admin-line pt-2">
                                <legend className="pr-2 text-sm font-semibold text-admin-ink">Arabic catalogue details</legend>
                                <div className="grid gap-4 pt-2 sm:grid-cols-2">
                                    {identityFields.map(({ name, label, maxLength }) => {
                                        const field = `${name}_ar` as const;
                                        return (
                                            <ArabicField
                                                key={field}
                                                name={field}
                                                label={label}
                                                maxLength={maxLength}
                                                value={form.data[field]}
                                                onChange={(value) => setText(field, value)}
                                                error={errors[field]}
                                            />
                                        );
                                    })}
                                    <div className="sm:col-span-2">
                                        <ArabicField
                                            name="description_ar"
                                            label="Description"
                                            maxLength={16000}
                                            multiline
                                            value={form.data.description_ar}
                                            onChange={(value) => setText('description_ar', value)}
                                            error={errors.description_ar}
                                        />
                                    </div>
                                </div>
                            </fieldset>
                        </>
                    )}
                    {step === 'food' && (
                        <FoodInformationFields
                            value={form.data}
                            arabic={form.data}
                            origins={origins}
                            errors={errors}
                            onChange={setText}
                            onArabicChange={setText}
                        />
                    )}
                    {step === 'cartons' && (
                        <>
                            <p className="text-sm text-admin-muted">
                                Give each carton size its own SKU. Buyers choose a carton when
                                requesting a quote.
                            </p>
                            {form.data.variants.map((variant, index) => {
                                const prefix = `variants.${index}`;
                                return (
                                    <fieldset
                                        key={variant.key}
                                        className="relative min-w-0 space-y-3 rounded-xl border border-admin-line p-3"
                                    >
                                        <legend className="px-1 text-sm font-semibold text-admin-ink">
                                            Carton {index + 1}
                                        </legend>
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <TextField
                                                name={`${prefix}.sku`}
                                                label="Wholesale SKU"
                                                value={variant.sku}
                                                maxLength={64}
                                                cartonSku
                                                required
                                                error={errors[`${prefix}.sku`]}
                                                onChange={(value) =>
                                                    updateCarton(index, 'sku', value)
                                                }
                                            />
                                            <ChoiceField
                                                name={`${prefix}.is_active`}
                                                label="Carton availability"
                                                choices={cartonAvailability}
                                                value={variant.is_active ? 'available' : 'hidden'}
                                                error={errors[`${prefix}.is_active`]}
                                                onChange={(value) =>
                                                    updateCarton(
                                                        index,
                                                        'is_active',
                                                        value === 'available',
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="grid gap-3 sm:grid-cols-3">
                                            <ChoiceField
                                                name={`${prefix}.unit`}
                                                label="Unit type"
                                                choices={unitOptions}
                                                value={variant.unit}
                                                error={errors[`${prefix}.unit`]}
                                                onChange={(value) =>
                                                    updateCarton(index, 'unit', value)
                                                }
                                            />
                                            <TextField
                                                name={`${prefix}.carton_size`}
                                                label="Units per carton"
                                                numeric
                                                required
                                                value={variant.carton_size}
                                                error={errors[`${prefix}.carton_size`]}
                                                onChange={(value) =>
                                                    updateCarton(index, 'carton_size', value)
                                                }
                                            />
                                            <TextField
                                                name={`${prefix}.net_weight_grams`}
                                                label="Net grams per unit"
                                                numeric
                                                value={variant.net_weight_grams}
                                                error={errors[`${prefix}.net_weight_grams`]}
                                                onChange={(value) =>
                                                    updateCarton(index, 'net_weight_grams', value)
                                                }
                                            />
                                        </div>
                                        {form.data.variants.length > 1 && (
                                            <div className="flex justify-end">
                                                <Button
                                                    type="button"
                                                    aria-label={`Remove carton ${index + 1}`}
                                                    className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-admin-danger hover:bg-admin-ink/10"
                                                    onClick={() => {
                                                        setRemoved({ index, variant });
                                                        changeCartons(
                                                            form.data.variants.filter(
                                                                (_, i) => i !== index,
                                                            ),
                                                            'add',
                                                        );
                                                    }}
                                                >
                                                    <Trash2 aria-hidden="true" className="size-4" />{' '}
                                                    Remove
                                                </Button>
                                            </div>
                                        )}
                                    </fieldset>
                                );
                            })}
                            <div className="flex flex-wrap items-center gap-3">
                                <Button
                                    type="button"
                                    data-add-carton=""
                                    className={secondary}
                                    disabled={form.data.variants.length >= 50}
                                    onClick={() =>
                                        changeCartons(
                                            [
                                                ...form.data.variants,
                                                cartonFields(sequence.current++),
                                            ],
                                            'variant',
                                        )
                                    }
                                >
                                    <Plus aria-hidden="true" className="size-4" /> Add carton
                                    variant
                                </Button>
                                {removed && (
                                    <Button
                                        type="button"
                                        className={secondary}
                                        disabled={form.data.variants.length >= 50}
                                        onClick={() => {
                                            const variants = [...form.data.variants];
                                            variants.splice(removed.index, 0, removed.variant);
                                            setRemoved(null);
                                            changeCartons(variants, 'add');
                                        }}
                                    >
                                        Undo removal
                                    </Button>
                                )}
                            </div>
                        </>
                    )}
                    {step === 'photo' && (
                        <ProductGalleryEditor
                            headingId={stepHeadingId}
                            mode={form.data.image_mode}
                            images={(product?.attachments ?? []).filter(({ id }) => !form.data.removed_images.includes(id))}
                            variants={form.data.variants.map((variant, index) => ({
                                ...variant,
                                id: variant.id ?? undefined,
                                name: `Carton ${index + 1}`,
                                imageKey: `carton-${variant.key}`,
                            }))}
                            sharedUploads={form.data.shared_images}
                            uploadLimits={imageUploadLimits}
                            disabled={form.processing}
                            onModeChange={(mode) => {
                                form.setData('image_mode', mode);
                                clearPhotoErrors();
                            }}
                            onUploadsChange={(index, images) => {
                                if (index === null) form.setData('shared_images', images);
                                else updateCarton(index, 'images', images);
                                clearPhotoErrors();
                            }}
                            onRemove={(id) => {
                                form.setData('removed_images', [...form.data.removed_images, id]);
                                clearPhotoErrors();
                            }}
                        />
                    )}
                    {step === 'visibility' && (
                        <div className="max-w-sm space-y-2">
                            <ChoiceField
                                name="is_active"
                                label="Publish status"
                                choices={statusOptions.slice(1)}
                                value={form.data.is_active ? 'published' : 'hidden'}
                                error={errors.is_active}
                                onChange={(value) => {
                                    form.setData('is_active', value === 'published');
                                    clearError('is_active');
                                }}
                            />
                            <p className="text-sm text-admin-muted">
                                Available cartons appear in the catalogue when the product is
                                published.
                            </p>
                        </div>
                    )}
                </fieldset>
            </form>
            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-admin-line px-4 py-3 sm:px-6">
                <Button
                    type="button"
                    className={secondary}
                    onClick={stepIndex === 0 ? close : () => goToStep(stepIndex - 1)}
                    disabled={form.processing}
                >
                    {stepIndex > 0 ? (
                        <>
                            <ChevronLeft aria-hidden="true" className="size-4" /> Back
                        </>
                    ) : (
                        'Cancel'
                    )}
                </Button>
                <Button type="submit" form={formId} className={primary} disabled={form.processing}>
                    {form.processing
                        ? 'Saving…'
                        : next
                          ? `Next: ${next.label.toLowerCase()}`
                          : product
                            ? 'Save changes'
                            : 'Add wholesale product'}
                    {next && <ChevronRight aria-hidden="true" className="size-4" />}
                </Button>
            </footer>
        </AdminModal>
    );
}

function TextField({
    name,
    label,
    value,
    onChange,
    error,
    maxLength,
    required,
    numeric,
    multiline,
    cartonSku,
}: {
    name: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    error?: string;
    maxLength?: number;
    required?: boolean;
    numeric?: boolean;
    multiline?: boolean;
    cartonSku?: boolean;
}) {
    const id = useId();
    const attributes = {
        id,
        name,
        value,
        maxLength,
        required,
        onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
            onChange(event.target.value),
        'aria-invalid': Boolean(error),
        'aria-describedby': error ? `${id}-error` : undefined,
        className: fieldClass,
    };
    return (
        <div className="min-w-0 space-y-1.5">
            <label htmlFor={id} className={labelClass}>
                {label}
            </label>
            {multiline ? (
                <Textarea {...attributes} rows={2} />
            ) : (
                <Input
                    {...attributes}
                    autoComplete="off"
                    spellCheck={!cartonSku}
                    data-carton-sku={cartonSku ? '' : undefined}
                    type={numeric ? 'number' : 'text'}
                    min={numeric ? 1 : undefined}
                    max={numeric ? 1000000 : undefined}
                />
            )}
            {error && (
                <p id={`${id}-error`} className="text-sm text-admin-danger">
                    {error}
                </p>
            )}
        </div>
    );
}

function ChoiceField({
    name,
    label,
    choices,
    value,
    onChange,
    error,
}: {
    name: string;
    label: string;
    choices: Choice[];
    value: string;
    onChange: (value: string) => void;
    error?: string;
}) {
    const id = useId();
    return (
        <div className="min-w-0 space-y-1.5">
            <label htmlFor={id} className={labelClass}>
                {label}
            </label>
            <ChoiceDropdown
                id={id}
                name={name}
                label={label}
                options={choices}
                value={value}
                onChange={onChange}
                className={fieldClass}
                searchable={false}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${id}-error` : undefined}
            />
            {error && (
                <p id={`${id}-error`} className="text-sm text-admin-danger">
                    {error}
                </p>
            )}
        </div>
    );
}

function DeleteWholesaleProduct({ product }: { product: WholesaleProduct }) {
    const [open, setOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);

    function destroy() {
        router.delete(`${route}/${product.id}`, {
            preserveScroll: true,
            onStart: () => setDeleting(true),
            onFinish: () => setDeleting(false),
            onSuccess: () => {
                setOpen(false);
                toast.success('Wholesale product deleted.');
            },
            onError: () => toast.error('Could not delete this wholesale product. Try again.'),
        });
    }

    return (
        <AlertDialog open={open} onOpenChange={(next) => { if (!deleting) setOpen(next); }}>
            <AlertDialogTrigger
                aria-label={`Delete ${product.name}`}
                title="Delete wholesale product"
                className={`${productListActionClass} text-admin-danger/90 hover:text-admin-danger`}
            >
                <Trash2 aria-hidden="true" className="size-4" />
            </AlertDialogTrigger>
            <AlertDialogBackdrop className="admin-modal-backdrop" />
            <AlertDialogContent className="admin-glass-dialog fixed inset-0 z-[61] m-auto h-fit w-[calc(100%-2rem)] max-w-md space-y-3 p-5 sm:p-6">
                <AlertDialogTitle className="admin-dialog-title text-base font-semibold">
                    Delete wholesale product?
                </AlertDialogTitle>
                <AlertDialogDescription className="wrap-anywhere text-sm text-admin-muted">
                    {product.name} and its carton variants will be removed from the wholesale
                    catalogue. Existing quotes will still show the products already listed on them.
                </AlertDialogDescription>
                <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <AlertDialogClose className={secondary} disabled={deleting}>
                        Cancel
                    </AlertDialogClose>
                    <Button
                        type="button"
                        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-admin-danger/40 px-4 text-sm font-semibold text-admin-danger hover:bg-admin-danger/10 disabled:opacity-60"
                        data-agent-confirm={`Deletes ${product.name} and its carton variants from wholesale`}
                        onClick={destroy}
                        disabled={deleting}
                    >
                        {deleting ? 'Deleting…' : 'Delete product'}
                    </Button>
                </div>
            </AlertDialogContent>
        </AlertDialog>
    );
}

const columns = 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1.25fr)_minmax(0,1fr)_110px_76px]';

export default function WholesaleProducts({
    products,
    filters,
    originOptions,
    imageUploadLimits,
}: Props) {
    const [search, setSearch] = useState(filters.search);
    const [editor, setEditor] = useState<{ product: WholesaleProduct | null } | null>(null);
    const hasFilters = Boolean(filters.search) || filters.status !== 'all';

    function filter(status: string, query = search) {
        router.get(
            route,
            { search: query.trim() || undefined, status: status === 'all' ? undefined : status },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    }

    return (
        <>
            <Head title="Wholesale products" />
            <h1 className="sr-only">Wholesale products</h1>
            <section className={productListClass} aria-label="Wholesale catalogue listings">
                <div className={productListToolbarClass}>
                    <ProductListSearch
                        label="Search wholesale products"
                        placeholder="Search name, SKU, brand or category…"
                        value={search}
                        onChange={setSearch}
                        onSubmit={() => filter(filters.status)}
                    />
                    <ChoiceDropdown
                        label="Filter by visibility"
                        options={statusOptions}
                        value={filters.status}
                        onChange={(value) => filter(value)}
                        searchable={false}
                        className={productListFilterClass}
                    />
                    {hasFilters && (
                        <button
                            type="button"
                            title="Reset filters"
                            aria-label="Reset filters"
                            className="admin-glass-pill text-admin-muted hover:text-admin-ink flex size-10 cursor-pointer items-center justify-center rounded-full"
                            onClick={() => {
                                setSearch('');
                                filter('all', '');
                            }}
                        >
                            <RotateCcw aria-hidden="true" className="size-4" />
                        </button>
                    )}
                    <a
                        href="/wholesale"
                        className="admin-glass-pill text-admin-ink inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium"
                    >
                        View catalogue <ArrowUpRight aria-hidden="true" className="size-4" />
                    </a>
                    <button
                        type="button"
                        className={productListPrimaryClass}
                        onClick={() => setEditor({ product: null })}
                    >
                        <Plus aria-hidden="true" className="size-4" /> Add wholesale product
                    </button>
                </div>

                <div className={`${productListHeadClass} ${columns}`}>
                    <div>Product</div>
                    <div>Brand &amp; Category</div>
                    <div>Carton variants</div>
                    <div>Status</div>
                    <div className="text-right">Actions</div>
                </div>

                <div className={productListRowsClass}>
                    {products.data.length ? products.data.map((product) => {
                        const [firstCarton] = product.variants;
                        const cover = productCover(
                            product.image_mode,
                            product.attachments,
                            product.variants,
                        );
                        const edit = () => setEditor({ product });
                        return (
                            <div key={product.id} className={`${productListRowClass} ${columns}`}>
                                <ProductIdentity
                                    name={product.name}
                                    imagePath={cover}
                                    description={firstCarton?.sku ?? '—'}
                                    onClick={edit}
                                />
                                <div className="min-w-0">
                                    <div className="truncate text-[14px] font-semibold text-admin-ink">{product.brand}</div>
                                    <div className="truncate text-[13px] font-medium text-admin-muted">{product.category}</div>
                                </div>
                                <div className="text-[14px] font-semibold text-admin-ink tabular-nums">
                                    {product.variants.length === 1
                                        ? firstCarton.pack
                                        : `${product.variants.length} variants`}
                                </div>
                                <div><ProductListStatus active={product.is_active} activeLabel="Published" /></div>
                                <div className="flex items-center justify-end gap-1">
                                    <button
                                        type="button"
                                        aria-label={`Edit ${product.name}`}
                                        title="Edit wholesale product"
                                        className={`${productListActionClass} text-admin-muted hover:text-admin-ink`}
                                        onClick={edit}
                                    >
                                        <Pencil aria-hidden="true" className="size-4" />
                                    </button>
                                    <DeleteWholesaleProduct product={product} />
                                </div>
                            </div>
                        );
                    }) : (
                        <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center text-admin-subtle">
                            <PackageOpen aria-hidden="true" className="mb-2 size-8 opacity-60" />
                            <p className="text-sm">
                                {hasFilters
                                    ? 'No wholesale products match your current filter.'
                                    : 'No wholesale products yet.'}
                            </p>
                        </div>
                    )}
                </div>

                <ProductPagination page={products} />
            </section>
            {editor && (
                <WholesaleEditor
                    product={editor.product}
                    origins={originOptions}
                    imageUploadLimits={imageUploadLimits}
                    onClose={() => setEditor(null)}
                />
            )}
        </>
    );
}
