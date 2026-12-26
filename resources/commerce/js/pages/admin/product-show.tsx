import { ArabicField } from '@/components/admin/arabic-field';
import {
    AdminTab,
    AdminTabsList,
    AdminTabsPanel,
} from '@/components/admin/admin-tabs';
import { Tabs } from '@ui-sdk/react/tabs';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    Calendar,
    Layers,
    Package,
    Plus,
    Save,
    Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AddVariantDialog } from '@/components/admin/add-variant-dialog';
import {
    isRetailPack,
    packagingFields,
    SkuPackagingFields,
    type PackagingField,
    type SkuPackaging,
} from '@/components/admin/sku-packaging-fields';
import { AdminModal } from '@/components/admin/admin-modal';
import { GlassCheckbox } from '@/components/admin/glass-checkbox';
import { CatalogueImage } from '@/components/admin/catalogue-image';
import {
    changedCountryPrices,
    CountryPriceFields,
    type PricingCountry,
    type VariantCountryPricing,
} from '@/components/admin/country-price-fields';
import {
    ProductImageList,
    productCover,
    type ImageMode,
    type ProductImage,
} from '@/components/admin/product-images';

type BatchRow = {
    id: number;
    product_variant_id: number;
    batch_number: string;
    quantity: number;
    manufactured_at: string | null;
    expires_at: string | null;
};

type VariantRow = SkuPackaging & VariantCountryPricing & {
    id: number;
    sku: string;
    name: string;
    name_ar?: string | null;
    price: string;
    compare_at_price: string | null;
    is_default: boolean;
    is_active: boolean;
    stock?: { sellable_quantity: number; low_stock_threshold: number } | null;
    batches: BatchRow[];
    batches_count: number;
    receivable_batches_count: number;
    default_stock_batch: BatchRow | null;
};

type ProductDetail = {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    badge: string | null;
    is_active: boolean;
    is_featured: boolean;
    brand?: { id: number; name: string } | null;
    category?: { id: number; name: string } | null;
    image_mode: ImageMode | null;
    attachments: ProductImage[];
    variants: VariantRow[];
};

type Props = {
    product: ProductDetail;
    pricingCountries: PricingCountry[];
    warehouseId: string;
    warehouseName: string | null;
    today: string;
    foodInformation: Record<string, string>;
};

function formatDate(iso: string | null): string {
    if (!iso) return '—';
    return iso.slice(0, 10);
}

function expiryTone(
    iso: string | null,
    today: string,
): {
    label: string;
    className: string;
} {
    if (!iso) {
        return { label: 'Missing expiry', className: 'text-admin-subtle' };
    }
    const diffDays =
        (Date.parse(iso.slice(0, 10)) - Date.parse(today)) / 86_400_000;

    if (diffDays < 0) {
        return { label: 'Expired', className: 'text-admin-danger' };
    }
    if (diffDays <= 30) {
        return { label: `${diffDays}d left`, className: 'text-admin-warning' };
    }
    return { label: formatDate(iso), className: 'text-admin-muted' };
}

export default function AdminProductShow({
    product,
    pricingCountries,
    foodInformation,
    warehouseId,
    warehouseName,
    today,
}: Props) {
    const [edits, setEdits] = useState<
        Record<number, Partial<VariantRow> | null>
    >({});
    const [defaultId, setDefaultId] = useState<number | null>(null);
    const variants = product.variants
        .filter((v) => edits[v.id] !== null)
        .map((v) => ({
            ...v,
            ...edits[v.id],
        }));
    const visibleDefaultId =
        variants.find((v) => v.id === defaultId)?.id ??
        variants.find((v) => v.is_default)?.id ??
        variants[0]?.id;
    const [savingVariants, setSavingVariants] = useState(false);
    const [variantErrors, setVariantErrors] = useState<Record<string, string>>(
        {},
    );

    // Add Stock Modal State
    const [stockModalOpen, setStockModalOpen] = useState(false);
    const [stockVariantId, setStockVariantId] = useState<string>('');
    const [batchMode, setBatchMode] = useState<'existing' | 'new'>('new');
    const [selectedBatchId, setSelectedBatchId] = useState<string>('');
    const [newBatchNumber, setNewBatchNumber] = useState('');
    const [newBatchExpiry, setNewBatchExpiry] = useState('');
    const [newBatchManufactured, setNewBatchManufactured] = useState('');
    const [addQuantity, setAddQuantity] = useState('10');
    const [submittingStock, setSubmittingStock] = useState(false);

    const totalStock = useMemo(
        () =>
            product.variants.reduce(
                (sum, v) => sum + (v.stock?.sellable_quantity ?? 0),
                0,
            ),
        [product.variants],
    );

    const savedVariants = product.variants;

    const activeStockVariant = useMemo(
        () =>
            savedVariants.find((v) => String(v.id) === stockVariantId) ??
            savedVariants[0],
        [savedVariants, stockVariantId],
    );

    const defaultBatch = activeStockVariant?.default_stock_batch;
    const selectedBatch =
        String(defaultBatch?.id) === selectedBatchId
            ? defaultBatch
            : activeStockVariant?.batches.find(
                  (batch) => String(batch.id) === selectedBatchId,
              );

    const selectStockBatch = (
        variant: VariantRow | undefined,
        batchId?: number,
    ) => {
        const id = batchId ?? variant?.default_stock_batch?.id;
        setBatchMode(id ? 'existing' : 'new');
        setSelectedBatchId(id ? String(id) : '');
    };

    const openAddStockModal = (variantId?: number, batchId?: number) => {
        const targetVariant =
            savedVariants.find((v) => v.id === variantId) ?? savedVariants[0];
        if (!targetVariant || !targetVariant.id) {
            toast.error('Save the new variant first before adding stock.');
            return;
        }

        setStockVariantId(String(targetVariant.id));
        selectStockBatch(targetVariant, batchId);

        setNewBatchNumber('');
        setNewBatchExpiry('');
        setNewBatchManufactured('');
        setAddQuantity('10');
        setStockModalOpen(true);
    };

    const handleVariantChangeInModal = (nextId: string) => {
        setStockVariantId(nextId);
        const target = savedVariants.find((v) => String(v.id) === nextId);
        selectStockBatch(target);
    };

    const updateVariantField = (
        id: number,
        field: 'name' | 'name_ar' | 'sku' | 'is_active' | PackagingField | 'priceEdits',
        value: string | boolean | VariantCountryPricing['priceEdits'],
    ) => {
        setEdits((prev) => ({
            ...prev,
            [id]: { ...prev[id], [field]: value },
        }));
    };

    const handleSaveVariants = (e: FormEvent) => {
        e.preventDefault();
        setSavingVariants(true);
        setVariantErrors({});

        router.put(
            `/admin/products/${product.id}/variants`,
            {
                variants: variants.map((v) => ({
                    id: v.id,
                    sku: v.sku,
                    ...Object.fromEntries(
                        packagingFields
                            .filter((field) => field !== 'net_weight_grams' || !isRetailPack(v))
                            .map((field) => [field, v[field] ?? null]),
                    ),
                    name: v.name,
                    name_ar: v.name_ar ?? '',
                    price: v.price,
                    market_prices: changedCountryPrices(
                        pricingCountries,
                        v.priceEdits,
                    ),
                    compare_at_price: v.compare_at_price || null,
                    is_default: v.id === visibleDefaultId,
                    is_active: v.is_active,
                })),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setEdits({});
                    setDefaultId(null);
                    toast.success('Variants and prices saved');
                },
                onError: (errs) => {
                    const firstErr = Object.values(errs)[0];
                    setVariantErrors(errs);
                    toast.error(firstErr ?? 'Could not update variants');
                    requestAnimationFrame(() =>
                        document
                            .querySelector<HTMLElement>(
                                '#product-variants-form [aria-invalid="true"]',
                            )
                            ?.focus(),
                    );
                },
                onFinish: () => setSavingVariants(false),
            },
        );
    };

    const handleAddStockSubmit = (e: FormEvent) => {
        e.preventDefault();
        setSubmittingStock(true);

        router.post(
            `/admin/products/${product.id}/stock`,
            {
                warehouse_id: Number(warehouseId),
                product_variant_id: Number(stockVariantId),
                batch_mode: batchMode,
                batch_id:
                    batchMode === 'existing' ? Number(selectedBatchId) : null,
                batch_number:
                    batchMode === 'new' ? newBatchNumber.trim() : null,
                expires_at: batchMode === 'new' ? newBatchExpiry : null,
                manufactured_at:
                    batchMode === 'new' && newBatchManufactured !== ''
                        ? newBatchManufactured
                        : null,
                quantity: Number.parseInt(addQuantity, 10) || 0,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success('Stock added to batch');
                    setStockModalOpen(false);
                },
                onError: (errs) => {
                    const firstErr = Object.values(errs)[0];
                    toast.error(firstErr ?? 'Could not add stock');
                },
                onFinish: () => setSubmittingStock(false),
            },
        );
    };

    const imgPath = productCover(
        product.image_mode,
        product.attachments,
        product.variants,
    );

    return (
        <>
            <Head title={product.name} />

            <div className="admin-glass-card flex h-full min-h-0 flex-col rounded-[28px] p-5 text-admin-ink">
                {/* Fixed Top Header */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-admin-line pb-4">
                    <div className="flex min-w-0 items-center gap-3.5">
                        <Link
                            href="/admin/products"
                            aria-label="Back to products"
                            className="admin-glass-pill flex size-10 shrink-0 items-center justify-center rounded-full text-admin-muted transition-[transform,color] duration-150 hover:text-admin-ink active:scale-[0.96]"
                        >
                            <ArrowLeft aria-hidden="true" className="size-4" />
                        </Link>

                        <CatalogueImage
                            src={imgPath}
                            name={product.name}
                            className="size-12"
                        />

                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h1 className="truncate text-[19px] font-semibold text-admin-ink">
                                    {product.name}
                                </h1>
                                <span
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[13px] font-semibold ${
                                        product.is_active
                                            ? 'border-admin-line bg-admin-ink/12 text-admin-ink'
                                            : 'border-admin-line bg-admin-ink/[0.06] text-admin-muted'
                                    }`}
                                >
                                    <span
                                        className={`size-2 rounded-full ${
                                            product.is_active
                                                ? 'bg-admin-positive'
                                                : 'bg-admin-ink/45'
                                        }`}
                                    />
                                    {product.is_active ? 'Active' : 'Hidden'}
                                </span>
                                <span className="rounded-full border border-admin-line bg-admin-ink/10 px-3 py-0.5 text-[13px] font-semibold text-admin-ink tabular-nums">
                                    {totalStock} sellable units
                                </span>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[14px] font-medium text-admin-muted">
                                <span>{product.brand?.name ?? 'No brand'}</span>
                                <span>·</span>
                                <span>
                                    {product.category?.name ?? 'Uncategorized'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href={`/admin/products/${product.id}/markets`}
                            className="admin-glass-pill inline-flex min-h-11 items-center rounded-full px-4 text-[13px] font-semibold"
                        >
                            Country pricing
                        </Link>
                        <AddVariantDialog
                            productId={product.id}
                            pricingCountries={pricingCountries}
                            firstVariant={savedVariants.length === 0}
                            disabled={savingVariants}
                            onDefaultCreated={() => setDefaultId(null)}
                        />
                        <button
                            type="submit"
                            form="product-variants-form"
                            disabled={savingVariants}
                            className="admin-glass-pill flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-admin-ink disabled:opacity-50"
                        >
                            <Save className="size-4" />
                            Save variants and prices
                        </button>
                        <button
                            type="button"
                            onClick={() => openAddStockModal()}
                            disabled={
                                !warehouseId || savedVariants.length === 0
                            }
                            className="admin-btn-primary flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-admin-accent px-4 text-[13px] font-semibold text-admin-on-accent shadow-[0_6px_18px_rgba(79,162,255,0.3)] transition-transform active:scale-[0.97]"
                        >
                            <Plus className="size-4" />
                            Add stock
                        </button>
                    </div>
                </div>

                {/* Scrollable Content */}
                <form
                    id="product-variants-form"
                    onSubmit={handleSaveVariants}
                    className="min-h-0 flex-1 space-y-4 overflow-y-auto pt-4 pr-1"
                >
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href="/admin/inventory"
                            className="inline-flex min-h-10 items-center px-2 text-sm font-medium text-admin-muted hover:text-admin-ink"
                        >
                            Manage inventory
                        </Link>
                    </div>
                    {product.description && (
                        <div className="rounded-2xl border border-admin-line bg-admin-ink/[0.04] px-4 py-3 text-[14px] leading-relaxed font-medium text-admin-muted">
                            {product.description}
                        </div>
                    )}

                    {Object.keys(foodInformation).length > 0 && (
                        <section
                            className="space-y-3 rounded-2xl border border-admin-line p-4"
                            aria-labelledby="saved-food-information"
                        >
                            <h2
                                id="saved-food-information"
                                className="text-sm font-semibold"
                            >
                                Food information
                            </h2>
                            <dl className="grid gap-3 sm:grid-cols-2">
                                {Object.entries(foodInformation).map(
                                    ([label, value]) => (
                                        <div key={label} className="min-w-0">
                                            <dt className="text-sm font-medium text-admin-ink">
                                                {label}
                                            </dt>
                                            <dd className="break-words whitespace-pre-line text-sm text-admin-muted">
                                                {value}
                                            </dd>
                                        </div>
                                    ),
                                )}
                            </dl>
                        </section>
                    )}

                    <ProductImageList
                        mode={product.image_mode}
                        images={product.attachments}
                        variants={product.variants}
                    />

                    <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2 text-[13px] font-semibold tracking-[0.06em] text-admin-muted uppercase">
                            <Layers className="size-4" />
                            Variants &amp; Stock Batches ({variants.length})
                        </div>
                    </div>

                    {variants.length > 1 && (
                        <div className="max-w-sm space-y-1.5 px-1">
                            <label
                                htmlFor="product-default-variant"
                                className="block text-[13px] font-medium text-admin-ink"
                            >
                                Default variant
                            </label>
                            <ChoiceDropdown
                                id="product-default-variant"
                                label="Default variant"
                                value={visibleDefaultId ?? ''}
                                options={variants.map((variant) => ({
                                    value: String(variant.id),
                                    label: `${variant.name} (${variant.sku})`,
                                }))}
                                onChange={(id) => setDefaultId(Number(id))}
                                searchable={variants.length > 6}
                                className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                            />
                        </div>
                    )}

                    {variants.map((v, index) => {
                        const qty = v.stock?.sellable_quantity ?? 0;
                        const low = v.stock?.low_stock_threshold ?? 5;
                        const stockColor =
                            qty === 0
                                ? 'text-admin-danger'
                                : qty <= low
                                  ? 'text-admin-warning'
                                  : 'text-admin-positive';
                        const batches = v.batches;

                        return (
                            <div
                                key={v.id}
                                className="space-y-3 rounded-[20px] border border-admin-line bg-admin-ink/[0.05] p-4"
                            >
                                <ArabicField label="Variant name" value={v.name_ar} maxLength={150}
                                    error={variantErrors[`variants.${index}.name_ar`]}
                                    onChange={value => updateVariantField(v.id, 'name_ar', value)} />
                                {/* Variant Inline Fields */}
                                <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-12">
                                    <div className="lg:col-span-4">
                                        <label className="mb-1.5 block text-[13px] font-medium text-admin-muted">
                                            Variant name
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="500 g pack…"
                                            value={v.name}
                                            onChange={(e) =>
                                                updateVariantField(
                                                    v.id,
                                                    'name',
                                                    e.target.value,
                                                )
                                            }
                                            className="admin-glass-input h-10 w-full rounded-xl px-3 text-[14px] font-medium"
                                        />
                                    </div>

                                    <div className="lg:col-span-4">
                                        <label className="mb-1.5 block text-[13px] font-medium text-admin-muted">
                                            SKU
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            spellCheck={false}
                                            autoComplete="off"
                                            placeholder="MA-M048…"
                                            maxLength={64}
                                            aria-label={`SKU for ${v.name || 'variant'}`}
                                            aria-invalid={Boolean(
                                                variantErrors[
                                                    `variants.${index}.sku`
                                                ],
                                            )}
                                            value={v.sku}
                                            onChange={(e) =>
                                                updateVariantField(
                                                    v.id,
                                                    'sku',
                                                    e.target.value,
                                                )
                                            }
                                            className="admin-glass-input h-10 w-full rounded-xl px-3 text-[14px] font-medium"
                                        />
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-3 lg:col-span-4 lg:justify-end">
                                        <div className="flex items-center gap-2">
                                            <GlassCheckbox
                                                checked={v.is_active}
                                                onChange={() =>
                                                    updateVariantField(
                                                        v.id,
                                                        'is_active',
                                                        !v.is_active,
                                                    )
                                                }
                                                ariaLabel={`Active ${v.name || 'variant'}`}
                                            />
                                            <span className="text-[13px] font-medium text-admin-ink">
                                                Active
                                            </span>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                setEdits((prev) => ({
                                                    ...prev,
                                                    [v.id]: null,
                                                }))
                                            }
                                            disabled={variants.length <= 1}
                                            aria-label="Remove variant"
                                            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-admin-danger transition-colors hover:bg-admin-ink/10 disabled:opacity-30"
                                        >
                                            <Trash2 className="size-3.5" />
                                        </button>
                                    </div>
                                </div>

                                <CountryPriceFields
                                    countries={pricingCountries}
                                    variant={v}
                                    errors={variantErrors}
                                    namePrefix={`variants[${index}][market_prices]`}
                                    errorPrefix={`variants.${index}.market_prices`}
                                    disabled={savingVariants}
                                    onChange={(code, amounts) =>
                                        updateVariantField(v.id, 'priceEdits', {
                                            ...v.priceEdits,
                                            [code]: amounts,
                                        })
                                    }
                                />
                                <SkuPackagingFields
                                    prefix={`variant-${v.id}`}
                                    value={v}
                                    onChange={(field, value) =>
                                        updateVariantField(v.id, field, value)
                                    }
                                    errors={variantErrors}
                                    errorPrefix={`variants.${index}.`}
                                />

                                {/* Batches List for Variant */}
                                <div className="rounded-2xl border border-admin-line bg-black/10 p-3">
                                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-3 text-[13px]">
                                            <span className="font-semibold text-admin-muted">
                                                Batches ({v.batches_count})
                                            </span>
                                            <span
                                                className={`font-semibold tabular-nums ${stockColor}`}
                                            >
                                                {qty} units total
                                            </span>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                openAddStockModal(v.id)
                                            }
                                            className="admin-glass-pill flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-admin-ink"
                                        >
                                            <Plus className="size-3.5" />
                                            Add stock to variant
                                        </button>
                                    </div>

                                    {batches.length === 0 ? (
                                        <div className="py-2 text-[13px] font-medium text-admin-subtle">
                                            No batches yet. Add stock to create
                                            the first batch with an expiry date.
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            {batches.map((b) => {
                                                const exp = expiryTone(
                                                    b.expires_at,
                                                    today,
                                                );
                                                return (
                                                    <div
                                                        key={b.id}
                                                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-admin-line bg-admin-ink/[0.045] px-3.5 py-2.5 text-[13px] font-medium"
                                                    >
                                                        <div className="flex flex-wrap items-center gap-4">
                                                            <span className="font-semibold text-admin-ink">
                                                                {b.batch_number}
                                                            </span>
                                                            <span
                                                                className={`inline-flex items-center gap-1.5 font-medium ${exp.className}`}
                                                            >
                                                                <Calendar className="size-3.5 opacity-80" />
                                                                Exp:{' '}
                                                                {formatDate(
                                                                    b.expires_at,
                                                                )}
                                                                {exp.label !==
                                                                    formatDate(
                                                                        b.expires_at,
                                                                    ) && (
                                                                    <span>
                                                                        (
                                                                        {
                                                                            exp.label
                                                                        }
                                                                        )
                                                                    </span>
                                                                )}
                                                            </span>
                                                            {b.manufactured_at && (
                                                                <span className="text-admin-muted">
                                                                    Mfg:{' '}
                                                                    {formatDate(
                                                                        b.manufactured_at,
                                                                    )}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="flex items-center gap-3">
                                                            <span className="text-[14px] font-semibold text-admin-ink tabular-nums">
                                                                {b.quantity}{' '}
                                                                units
                                                            </span>
                                                            {b.expires_at &&
                                                                b.expires_at.slice(
                                                                    0,
                                                                    10,
                                                                ) >= today && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            openAddStockModal(
                                                                                v.id,
                                                                                b.id,
                                                                            )
                                                                        }
                                                                        className="cursor-pointer rounded-lg border border-admin-line bg-admin-ink/10 px-3 py-1 text-xs font-semibold text-admin-ink transition-colors hover:bg-admin-ink/18"
                                                                    >
                                                                        + Add
                                                                        stock
                                                                    </button>
                                                                )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                    {v.batches_count > batches.length && (
                                        <Link
                                            href={`/admin/products/${product.id}/variants/${v.id}/batches`}
                                            aria-label={`View all batches for ${v.name} (${v.sku})`}
                                            className="admin-glass-pill mt-3 inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 text-xs font-semibold text-admin-ink"
                                        >
                                            View all batches
                                            <ArrowRight
                                                aria-hidden="true"
                                                className="size-3.5"
                                            />
                                        </Link>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </form>
            </div>

            {/* Add Stock to Batch Modal */}
            <AdminModal
                open={stockModalOpen}
                onClose={() => setStockModalOpen(false)}
                ariaLabel="Add Stock to Batch"
                maxWidthClass="max-w-lg"
            >
                <div className="admin-dialog-head flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
                    <div className="flex items-center gap-3">
                        <span className="admin-glass-pill flex size-8 items-center justify-center rounded-xl">
                            <Package
                                aria-hidden="true"
                                className="size-4 text-[var(--text-muted)]"
                            />
                        </span>
                        <h2 className="text-[16px] font-semibold text-[var(--text)]">
                            Add Stock to Batch
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={() => setStockModalOpen(false)}
                        className="admin-glass-pill h-10 shrink-0 cursor-pointer rounded-full px-4 text-[13px] font-semibold text-admin-ink"
                    >
                        Close
                    </button>
                </div>

                <form
                    id="add-stock-batch-form"
                    onSubmit={handleAddStockSubmit}
                    className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
                >
                    <p className="text-sm text-admin-muted">{warehouseName}</p>
                    <div>
                        <label
                            htmlFor="choice-product-variant"
                            className="mb-1.5 block text-xs font-semibold tracking-[0.06em] text-[var(--text-subtle)] uppercase"
                        >
                            Product variant
                        </label>
                        <ChoiceDropdown
                            value={stockVariantId}
                            onChange={(value) =>
                                handleVariantChangeInModal(value)
                            }
                            required
                            className="admin-glass-input h-10 w-full rounded-xl px-3 text-[14px] font-medium"
                            label="Product variant"
                            id="choice-product-variant"
                            source={`/admin/options/variants?product=${product.id}`}
                            selectedLabel={
                                activeStockVariant
                                    ? `${activeStockVariant.name} (${activeStockVariant.sku})`
                                    : undefined
                            }
                        />
                    </div>

                    {/* 2. Batch Selection */}
                    <Tabs
                        value={batchMode}
                        onValueChange={(value) => {
                            if (value === 'existing' || value === 'new')
                                setBatchMode(value);
                        }}
                    >
                        <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-xs font-semibold tracking-[0.06em] text-[var(--text-subtle)] uppercase">
                                Batch
                            </span>
                            <AdminTabsList aria-label="Batch selection">
                                <AdminTab
                                    value="existing"
                                    disabled={
                                        !activeStockVariant?.receivable_batches_count
                                    }
                                >
                                    Existing batch
                                </AdminTab>
                                <AdminTab value="new">New batch</AdminTab>
                            </AdminTabsList>
                        </div>

                        <AdminTabsPanel
                            value="existing"
                            className="admin-modal-section p-3"
                        >
                            <label
                                htmlFor="choice-batch"
                                className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]"
                            >
                                Batch *
                            </label>
                            <ChoiceDropdown
                                value={selectedBatchId}
                                onChange={(value) => setSelectedBatchId(value)}
                                required
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-[14px] font-medium"
                                label="Batch"
                                id="choice-batch"
                                source={`/admin/options/batches?variant=${stockVariantId}&warehouse=${warehouseId}`}
                                selectedLabel={
                                    selectedBatch
                                        ? `${selectedBatch.batch_number} · Exp: ${formatDate(selectedBatch.expires_at)} · ${selectedBatch.quantity} units`
                                        : undefined
                                }
                            />
                        </AdminTabsPanel>
                        <AdminTabsPanel
                            value="new"
                            className="admin-modal-section grid grid-cols-1 gap-3 p-3 sm:grid-cols-2"
                        >
                            <div className="sm:col-span-2">
                                <label className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]">
                                    Batch number *
                                </label>
                                <input
                                    type="text"
                                    required
                                    spellCheck={false}
                                    autoComplete="off"
                                    placeholder="e.g. LOT-2026-09…"
                                    value={newBatchNumber}
                                    onChange={(e) =>
                                        setNewBatchNumber(e.target.value)
                                    }
                                    className="admin-glass-input h-10 w-full rounded-xl px-3 text-[14px] font-medium"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]">
                                    Expiry date *
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={newBatchExpiry}
                                    onChange={(e) =>
                                        setNewBatchExpiry(e.target.value)
                                    }
                                    className="admin-glass-input h-10 w-full rounded-xl px-3 text-[14px] font-medium"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]">
                                    Manufactured (optional)
                                </label>
                                <input
                                    type="date"
                                    value={newBatchManufactured}
                                    onChange={(e) =>
                                        setNewBatchManufactured(e.target.value)
                                    }
                                    className="admin-glass-input h-10 w-full rounded-xl px-3 text-[14px] font-medium"
                                />
                            </div>
                        </AdminTabsPanel>
                    </Tabs>

                    {/* Quantity to Add */}
                    <div>
                        <label
                            htmlFor="stock-receipt-quantity"
                            className="mb-1.5 block text-xs font-semibold tracking-[0.06em] text-[var(--text-subtle)] uppercase"
                        >
                            Quantity to add
                        </label>
                        <div className="admin-modal-section flex items-center gap-2 p-3">
                            <input
                                type="number"
                                min="1"
                                required
                                id="stock-receipt-quantity"
                                name="quantity"
                                value={addQuantity}
                                onChange={(e) => setAddQuantity(e.target.value)}
                                className="admin-glass-input h-10 min-w-0 flex-1 rounded-xl px-3 text-[14px] font-semibold tabular-nums"
                            />
                            {[5, 10, 25].map((preset) => (
                                <button
                                    key={preset}
                                    type="button"
                                    aria-label={`Set quantity to ${preset}`}
                                    onClick={() =>
                                        setAddQuantity(String(preset))
                                    }
                                    className="admin-glass-pill h-10 cursor-pointer rounded-xl px-3 text-[13px] font-semibold"
                                >
                                    {preset}
                                </button>
                            ))}
                        </div>
                    </div>
                </form>

                <div className="admin-dialog-foot flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-5 py-3">
                    <button
                        type="button"
                        onClick={() => setStockModalOpen(false)}
                        className="admin-glass-pill h-9 cursor-pointer rounded-xl px-4 text-[13px] font-semibold"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="add-stock-batch-form"
                        disabled={submittingStock}
                        className="admin-btn-primary h-9 cursor-pointer rounded-xl px-4 text-[13px] font-semibold disabled:opacity-60"
                    >
                        {submittingStock ? 'Adding…' : 'Add stock'}
                    </button>
                </div>
            </AdminModal>
        </>
    );
}
