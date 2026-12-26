import {
    productArabicFields,
    type ProductArabicField,
} from '@/components/admin/arabic-field';
import { BilingualTextPair } from '@/components/admin/bilingual-text-field';
import {
    ChoiceDropdown,
    choicesFromLabels,
    type Choice,
} from '@/components/choice-dropdown';
import { Head, Link, router } from '@inertiajs/react';
import {
    Edit2,
    ChevronLeft,
    ChevronRight,
    Package,
    Plus,
    RotateCcw,
    Trash2,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AdminModal } from '@/components/admin/admin-modal';
import {
    ProductPagination,
    type ProductPaginationData,
} from '@/components/admin/product-pagination';
import { ProductWizardSteps } from '@/components/admin/product-wizard-steps';
import { ProductIdentity } from '@/components/admin/product-identity';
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
import {
    ProductGalleryEditor,
    productCover,
    productImageMode,
    type ImageMode,
    type ImageUpload,
    type ImageUploadLimits,
    type ProductImage,
} from '@/components/admin/product-images';
import { ViewButton } from '@/components/admin/view-button';
import { GlassCheckbox } from '@/components/admin/glass-checkbox';
import { CatalogueImage } from '@/components/admin/catalogue-image';
import {
    changedCountryPrices,
    CountryPriceFields,
    type PricingCountry,
    type VariantCountryPricing,
} from '@/components/admin/country-price-fields';
import {
    FoodInformationFields,
    foodFieldNames,
    type FoodInformation,
} from '@/components/admin/food-information-fields';
import {
    isRetailPack,
    packagingFields,
    retailPackErrors,
    SkuPackagingFields,
    type SkuPackaging,
} from '@/components/admin/sku-packaging-fields';

type VariantRow = SkuPackaging &
    VariantCountryPricing & {
        id?: number;
        sku: string;
        name: string;
        name_ar?: string | null;
        price: string;
        compare_at_price: string;
        is_default: boolean;
        is_active: boolean;
        stocks?: { sellable_quantity: number; low_stock_threshold: number }[];
        imageKey?: string;
        images?: ImageUpload[];
    };

type ProductRow = Partial<Record<ProductArabicField, string | null>> &
    FoodInformation & {
        id: number;
        brand_id: number;
        category_id: number;
        name: string;
        slug: string;
        description: string | null;
        use_cases: string | null;
        search_aliases: string | null;
        badge: string | null;
        is_active: boolean;
        is_featured: boolean;
        brand?: { id: number; name: string } | null;
        category?: { id: number; name: string } | null;
        variants: VariantRow[];
        image_mode: ImageMode | null;
        attachments: ProductImage[];
    };

type Option = { id: number; name: string; parent?: { name: string } | null };

type Props = {
    products: ProductPaginationData & { data: ProductRow[] };
    pricingCountries: PricingCountry[];
    imageUploadLimits: ImageUploadLimits;
    originOptions: Choice[];
    photoOptions: Choice[];
    counts: {
        all: number;
        active: number;
        featured: number;
        low_stock: number;
        hidden: number;
    };
    defaultBrand: Option | null;
    defaultCategory: Option | null;
    filters: {
        search: string;
        brand_id: string;
        category_id: string;
        brand_label?: string | null;
        category_label?: string | null;
        status: string;
    };
};

const productSearchFields = [
    {
        name: 'use_cases',
        label: 'Use cases',
        help: 'Occasions or needs this product fits, such as gifting or sharing.',
    },
    {
        name: 'search_aliases',
        label: 'Search aliases',
        help: 'Local names and alternate spellings shoppers might search for.',
    },
] as const;

type ProductSearchField = (typeof productSearchFields)[number]['name'];

const productSteps = [
    { id: 'details', label: 'Details', title: 'Product details' },
    { id: 'food', label: 'Food info', title: 'Food information' },
    { id: 'variants', label: 'Variants', title: 'Variants and pricing' },
    { id: 'photos', label: 'Photos', title: 'Product photos' },
    { id: 'storefront', label: 'Storefront', title: 'Search and visibility' },
] as const;

type ProductStep = (typeof productSteps)[number]['id'];

function stepForField(field: string): ProductStep {
    if (
        /^(product_photo|image_mode|image_path|image_file|gallery_images|shared_images|removed_images|variants\.\d+\.images)(\.|$)/.test(
            field,
        )
    )
        return 'photos';
    if (field === 'variants' || field.startsWith('variants.'))
        return 'variants';
    if (
        foodFieldNames.some(
            (name) => field === name || field === name + '_ar',
        ) ||
        field === 'origin_ar'
    )
        return 'food';
    if (
        /^(use_cases|search_aliases|is_active|is_featured)(?:_ar)?$/.test(field)
    )
        return 'storefront';
    return 'details';
}

export default function AdminProducts({
    products,
    pricingCountries,
    imageUploadLimits,
    originOptions,
    photoOptions,
    defaultBrand,
    defaultCategory,
    filters,
}: Props) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [brandId, setBrandId] = useState(filters.brand_id ?? '');
    const [categoryId, setCategoryId] = useState(filters.category_id ?? '');
    const [statusFilter, setStatusFilter] = useState(filters.status || 'all');

    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<ProductRow | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [step, setStep] = useState<ProductStep>('details');
    const stepIndex = productSteps.findIndex(({ id }) => id === step);
    const lastStep = stepIndex === productSteps.length - 1;
    const focusIntent = useRef<'heading' | 'error'>(null);
    const wizardForm = useRef<HTMLFormElement>(null);

    const [formBrandId, setFormBrandId] = useState<string>('');
    const [formBrandLabel, setFormBrandLabel] = useState<string>();
    const [formCategoryId, setFormCategoryId] = useState<string>('');
    const [formCategoryLabel, setFormCategoryLabel] = useState<string>();
    const [formName, setFormName] = useState('');
    const [formDescription, setFormDescription] = useState('');
    const [formBadge, setFormBadge] = useState('');
    const [arabic, setArabic] = useState<
        Partial<Record<ProductArabicField, string>>
    >({});
    const [foodInformation, setFoodInformation] = useState<FoodInformation>({});
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const stepError = Object.entries(formErrors).find(
        ([field]) => stepForField(field) === step,
    )?.[1];
    const [productPhoto, setProductPhoto] = useState('');
    useEffect(() => {
        const form = wizardForm.current;
        if (!form || !focusIntent.current) return;
        const invalid =
            focusIntent.current === 'error'
                ? form.querySelector<HTMLElement>('[aria-invalid="true"]')
                : null;
        focusIntent.current = null;
        const panel = invalid?.closest('details');
        if (panel) panel.open = true;
        form.scrollTop = 0;
        const target =
            invalid ?? form.querySelector<HTMLElement>('#product-step-heading');
        target?.focus({ preventScroll: true });
        (invalid?.closest('[data-packaging-field]') ?? invalid)?.scrollIntoView({
            block: 'nearest',
        });
    }, [formErrors, step]);
    const [formSearch, setFormSearch] = useState<
        Record<ProductSearchField, string>
    >({
        use_cases: '',
        search_aliases: '',
    });
    const [formActive, setFormActive] = useState(false);
    const [formFeatured, setFormFeatured] = useState(false);
    const [formImageMode, setFormImageMode] = useState<ImageMode | null>(null);
    const [sharedUploads, setSharedUploads] = useState<ImageUpload[]>([]);
    const [removedImages, setRemovedImages] = useState<number[]>([]);
    const [imageError, setImageError] = useState<string>();
    const [formVariants, setFormVariants] = useState<VariantRow[]>([
        {
            sku: '',
            retail_unit: 'piece',
            name: 'Single piece',
            price: '0',
            compare_at_price: '',
            is_default: true,
            is_active: true,
        },
    ]);
    const galleryMode = productImageMode(
        formImageMode,
        editing?.attachments ?? [],
    );

    const navigateWithFilters = (overrides?: Partial<Props['filters']>) => {
        router.get(
            '/admin/products',
            {
                search: overrides?.search ?? search,
                brand_id: overrides?.brand_id ?? brandId,
                category_id: overrides?.category_id ?? categoryId,
                status: overrides?.status ?? statusFilter,
            },
            { preserveState: true, replace: true },
        );
    };

    const clearAllFilters = () => {
        setSearch('');
        setBrandId('');
        setCategoryId('');
        setStatusFilter('all');
        navigateWithFilters({
            search: '',
            brand_id: '',
            category_id: '',
            status: 'all',
        });
    };

    const hasActiveFilters =
        search !== '' ||
        brandId !== '' ||
        categoryId !== '' ||
        statusFilter !== 'all';

    const allSelected =
        products.data.length > 0 &&
        products.data.every((p) => selectedIds.includes(p.id));

    const toggleSelectAll = () => {
        if (allSelected) {
            setSelectedIds([]);
        } else {
            setSelectedIds(products.data.map((p) => p.id));
        }
    };

    const toggleRow = (id: number) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );
    };

    const openCreate = () => {
        setStep('details');
        setEditing(null);
        setFormBrandId(String(defaultBrand?.id ?? ''));
        setFormBrandLabel(defaultBrand?.name);
        setFormCategoryId(String(defaultCategory?.id ?? ''));
        setFormCategoryLabel(defaultCategory?.name);
        setFormName('');
        setFormDescription('');
        setFormBadge('');
        setArabic({});
        setFoodInformation({});
        setFormErrors({});
        setProductPhoto('');
        setFormSearch({ use_cases: '', search_aliases: '' });
        setFormActive(false);
        setFormFeatured(false);
        setFormImageMode('shared');
        setSharedUploads([]);
        setRemovedImages([]);
        setImageError(undefined);
        setFormVariants([
            {
                sku: '',
                retail_unit: 'piece',
                name: 'Single piece',
                price: '0',
                compare_at_price: '',
                is_default: true,
                is_active: true,

                imageKey: crypto.randomUUID(),
            },
        ]);
        setModalOpen(true);
    };

    const openEdit = (p: ProductRow) => {
        setStep('details');
        setEditing(p);
        setFormBrandId(String(p.brand_id));
        setFormBrandLabel(p.brand?.name);
        setFormCategoryId(String(p.category_id));
        setFormCategoryLabel(p.category?.name);
        setFormName(p.name);
        setFormDescription(p.description ?? '');
        setFormBadge(p.badge ?? '');
        setArabic(
            Object.fromEntries(
                productArabicFields.map(({ name }) => [name, p[name] ?? '']),
            ),
        );
        setFoodInformation(
            Object.fromEntries(foodFieldNames.map((name) => [name, p[name]])),
        );
        setFormErrors({});
        setProductPhoto('');
        setFormSearch({
            use_cases: p.use_cases ?? '',
            search_aliases: p.search_aliases ?? '',
        });
        setFormActive(p.is_active);
        setFormFeatured(p.is_featured);
        setFormImageMode(p.image_mode);
        setSharedUploads([]);
        setRemovedImages([]);
        setImageError(undefined);
        setFormVariants(
            p.variants.map((v) => ({
                id: v.id,
                sku: v.sku,
                ...Object.fromEntries(
                    packagingFields.map((field) => [field, v[field]]),
                ),
                name: v.name,
                name_ar: v.name_ar,
                price: String(v.price),
                market_prices: v.market_prices,
                compare_at_price: v.compare_at_price
                    ? String(v.compare_at_price)
                    : '',
                is_default: v.is_default,
                is_active: v.is_active,
            })),
        );
        setModalOpen(true);
    };

    const addVariantRow = () => {
        setFormVariants((prev) => [
            ...prev,
            {
                sku: '',
                retail_unit: 'piece',
                name: '',
                price: '0',
                compare_at_price: '',
                is_default: false,
                is_active: true,

                imageKey: crypto.randomUUID(),
            },
        ]);
    };

    const removeVariantRow = (idx: number) => {
        setFormVariants((prev) => {
            if (prev.length <= 1) return prev;
            const next = prev.filter((_, i) => i !== idx);
            if (!next.some((v) => v.is_default)) {
                next[0].is_default = true;
            }
            return next;
        });
    };

    const updateVariant = (
        idx: number,
        field: keyof VariantRow,
        value: string | boolean,
    ) => {
        setFormVariants((prev) =>
            prev.map((row, i) => {
                if (field === 'is_default' && value === true) {
                    return { ...row, is_default: i === idx };
                }
                return i === idx ? { ...row, [field]: value } : row;
            }),
        );
    };

    const changeArabic = (field: ProductArabicField, value: string) =>
        setArabic((current) => ({ ...current, [field]: value }));

    const showErrors = (errors: Record<string, string>) => {
        const fields = Object.keys(errors);
        const first = productSteps.find(({ id }) =>
            fields.some((field) => stepForField(field) === id),
        );
        focusIntent.current = 'error';
        setFormErrors(errors);
        setStep(first?.id ?? step);
    };

    const validateBefore = (targetIndex: number) => {
        const errors: Record<string, string> = {};
        if (!formBrandId) errors.brand_id = 'Choose a brand.';
        if (!formCategoryId) errors.category_id = 'Choose a category.';
        if (!formName.trim()) errors.name = 'Enter the English product name.';
        formVariants.forEach((variant, index) => {
            if (!variant.sku.trim())
                errors[`variants.${index}.sku`] = 'Enter a SKU.';
            if (!variant.name.trim())
                errors[`variants.${index}.name`] =
                    'Enter the English variant name.';
            Object.assign(errors, retailPackErrors(variant, `variants.${index}.`));
        });

        const required = Object.fromEntries(
            Object.entries(errors).filter(
                ([field]) =>
                    productSteps.findIndex(
                        ({ id }) => id === stepForField(field),
                    ) < targetIndex,
            ),
        );
        if (!Object.keys(required).length) return true;
        showErrors({ ...required });
        return false;
    };

    const goToStep = (index: number) => {
        if (submitting || index === stepIndex) return;
        if (index > stepIndex && !validateBefore(index)) return;
        focusIntent.current = 'heading';
        setStep(productSteps[index].id);
    };

    const closeWizard = () => {
        if (!submitting) setModalOpen(false);
    };

    const clearError = (field: string) => {
        if (!formErrors[field]) return;
        setFormErrors((previous) => {
            const next = { ...previous };
            delete next[field];
            return next;
        });
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        if (!lastStep) {
            goToStep(stepIndex + 1);
            return;
        }
        if (!validateBefore(productSteps.length)) return;
        setSubmitting(true);
        setFormErrors({});
        setImageError(undefined);

        const fd = new FormData();
        if (editing) {
            fd.append('_method', 'PUT');
        }
        fd.append('brand_id', formBrandId);
        fd.append('category_id', formCategoryId);
        fd.append('name', formName);
        if (editing?.slug.trim()) fd.append('slug', editing.slug.trim());
        fd.append('description', formDescription);
        fd.append('badge', formBadge);
        for (const { name } of productArabicFields)
            fd.append(name, arabic[name] ?? '');
        for (const name of foodFieldNames) {
            fd.append(name, foodInformation[name] ?? '');
        }
        if (productPhoto && galleryMode === 'shared') {
            fd.append('product_photo', productPhoto);
        }
        for (const { name } of productSearchFields) {
            fd.append(name, formSearch[name]);
        }
        fd.append('is_active', formActive ? '1' : '0');
        fd.append('is_featured', formFeatured ? '1' : '0');
        if (
            formImageMode ||
            sharedUploads.length ||
            removedImages.length ||
            formVariants.some((variant) => variant.images?.length)
        ) {
            fd.append('image_mode', galleryMode);
        }
        sharedUploads.forEach(({ file }) => fd.append('shared_images[]', file));
        removedImages.forEach((id) =>
            fd.append('removed_images[]', String(id)),
        );

        formVariants.forEach((v, idx) => {
            if (v.id) fd.append(`variants[${idx}][id]`, String(v.id));
            fd.append(`variants[${idx}][sku]`, v.sku);
            for (const field of packagingFields) {
                if (field === 'net_weight_grams' && isRetailPack(v)) continue;
                fd.append(
                    `variants[${idx}][${field}]`,
                    String(v[field] ?? ''),
                );
            }
            fd.append(`variants[${idx}][name]`, v.name);
            fd.append(`variants[${idx}][name_ar]`, v.name_ar ?? '');
            fd.append(`variants[${idx}][price]`, v.price);
            if (v.compare_at_price !== '') {
                fd.append(
                    `variants[${idx}][compare_at_price]`,
                    v.compare_at_price,
                );
            }
            fd.append(`variants[${idx}][is_default]`, v.is_default ? '1' : '0');
            fd.append(`variants[${idx}][is_active]`, v.is_active ? '1' : '0');
            for (const [code, prices] of Object.entries(
                changedCountryPrices(pricingCountries, v.priceEdits),
            )) {
                for (const [field, value] of Object.entries(prices)) {
                    fd.append(
                        `variants[${idx}][market_prices][${code}][${field}]`,
                        value,
                    );
                }
            }
            v.images?.forEach(({ file }) =>
                fd.append(`variants[${idx}][images][]`, file),
            );
        });

        const url = editing
            ? `/admin/products/${editing.id}`
            : '/admin/products';

        router.post(url, fd, {
            forceFormData: true,
            onSuccess: () => {
                toast.success(editing ? 'Product updated' : 'Product created');
                setModalOpen(false);
            },
            onError: (errs) => {
                showErrors(errs);
                setImageError(
                    Object.entries(errs).find(
                        ([field]) =>
                            stepForField(field) === 'photos' &&
                            field !== 'product_photo',
                    )?.[1],
                );
            },
            onFinish: () => setSubmitting(false),
        });
    };

    const handleDelete = (p: ProductRow) => {
        router.delete(`/admin/products/${p.id}`, {
            onSuccess: () => toast.success('Product deleted'),
        });
    };

    return (
        <>
            <Head title="Products" />

            {/* Single Unified Full-Height Glass Table Card */}
            <section className={productListClass}>
                {/* Fixed Top Toolbar — Customized for Product Management */}
                <div className={productListToolbarClass}>
                    {/* Search Bar */}
                    <ProductListSearch
                        label="Search products"
                        value={search}
                        onChange={setSearch}
                        onSubmit={() => navigateWithFilters()}
                        placeholder="Search name, SKU, barcode or brand…"
                    />

                    {/* Category Filter */}
                    <ChoiceDropdown
                        value={categoryId}
                        onChange={(value) => {
                            setCategoryId(value);
                            navigateWithFilters({ category_id: value });
                        }}
                        className={productListFilterClass}
                        label="Filter by category"
                        id="choice-filter-by-category"
                        options={[{ value: '', label: 'All categories' }]}
                        source="/admin/options/categories"
                        selectedLabel={filters.category_label ?? undefined}
                    />

                    {/* Brand Filter */}
                    <ChoiceDropdown
                        value={brandId}
                        onChange={(value) => {
                            setBrandId(value);
                            navigateWithFilters({ brand_id: value });
                        }}
                        className={productListFilterClass}
                        label="Filter by brand"
                        id="choice-filter-by-brand"
                        options={[{ value: '', label: 'All brands' }]}
                        source="/admin/options/brands"
                        selectedLabel={filters.brand_label ?? undefined}
                    />

                    {/* Stock / Visibility Quick Filter */}
                    <ChoiceDropdown
                        value={statusFilter}
                        onChange={(value) => {
                            setStatusFilter(value);
                            navigateWithFilters({ status: value });
                        }}
                        className={productListFilterClass}
                        label="Filter by status or stock"
                        id="choice-filter-by-status-or-stock"
                        options={[
                            { value: 'all', label: 'All statuses' },
                            { value: 'active', label: 'Active' },
                            { value: 'featured', label: 'Featured' },
                            { value: 'low_stock', label: 'Low stock' },
                            { value: 'hidden', label: 'Hidden' },
                        ]}
                    />

                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={clearAllFilters}
                            title="Reset filters"
                            aria-label="Reset filters"
                            className="admin-glass-pill text-admin-muted hover:text-admin-ink flex size-10 cursor-pointer items-center justify-center rounded-full"
                        >
                            <RotateCcw className="size-4" />
                        </button>
                    )}

                    {/* Add Product Button */}
                    <button
                        type="button"
                        onClick={openCreate}
                        className={productListPrimaryClass}
                    >
                        <Plus className="size-4" />
                        Add product
                    </button>
                </div>

                {/* Fixed Table Header */}
                <div className={`${productListHeadClass} grid-cols-[36px_minmax(200px,2fr)_minmax(140px,1.2fr)_80px_110px_110px_140px_108px]`}>
                    <div className="flex items-center justify-center">
                        <GlassCheckbox
                            checked={allSelected}
                            onChange={toggleSelectAll}
                            ariaLabel="Select all products"
                        />
                    </div>
                    <div>Product</div>
                    <div>Brand &amp; Category</div>
                    <div className="text-right">Variants</div>
                    <div className="text-right">Country prices</div>
                    <div className="pl-2">Status</div>
                    <div>Sellable stock</div>
                    <div className="text-right">Actions</div>
                </div>

                {/* Scrollable Inner Rows */}
                <div className={productListRowsClass}>
                    {products.data.length === 0 ? (
                        <div className="text-admin-subtle flex h-full min-h-[220px] flex-col items-center justify-center text-center">
                            <Package className="mb-2 size-8 opacity-60" />
                            <p className="text-sm">
                                No products match your current filter.
                            </p>
                        </div>
                    ) : (
                        products.data.map((p) => {
                            const defVar = p.variants[0];
                            const stockRecords = p.variants.flatMap(
                                (variant) => variant.stocks ?? [],
                            );
                            const totalStock = stockRecords.reduce(
                                (sum, stock) => sum + stock.sellable_quantity,
                                0,
                            );
                            const isOut = totalStock === 0;
                            const isLow = stockRecords.some(
                                (stock) =>
                                    stock.sellable_quantity <=
                                    stock.low_stock_threshold,
                            );
                            const imgPath = productCover(
                                p.image_mode,
                                p.attachments,
                                p.variants,
                            );
                            const checked = selectedIds.includes(p.id);
                            const barCount = isOut ? 0 : isLow ? 2 : 3;

                            return (
                                <div
                                    key={p.id}
                                    className={`${productListRowClass} lg:grid-cols-[36px_minmax(200px,2fr)_minmax(140px,1.2fr)_80px_110px_110px_140px_108px]`}
                                >
                                    {/* Custom Glass Checkbox */}
                                    <div className="hidden items-center justify-center lg:flex">
                                        <GlassCheckbox
                                            checked={checked}
                                            onChange={() => toggleRow(p.id)}
                                            ariaLabel={`Select ${p.name}`}
                                        />
                                    </div>

                                    {/* Product Avatar + Name + SKU */}
                                    <ProductIdentity
                                        id={p.id}
                                        name={p.name}
                                        imagePath={imgPath}
                                        description={defVar?.sku ?? '—'}
                                    />

                                    {/* Brand & Category */}
                                    <div className="min-w-0">
                                        <div className="text-admin-ink truncate text-[14px] font-semibold">
                                            {p.brand?.name ?? 'No brand'}
                                        </div>
                                        <div className="text-admin-muted truncate text-[13px] font-medium">
                                            {p.category?.name ??
                                                'Uncategorized'}
                                        </div>
                                    </div>

                                    {/* Variants Count */}
                                    <div className="text-admin-ink text-left text-[14px] font-semibold tabular-nums lg:text-right">
                                        {p.variants.length}
                                    </div>

                                    <div className="lg:text-right">
                                        <Link
                                            href={`/admin/products/${p.id}/markets`}
                                            aria-label={`Country pricing for ${p.name}`}
                                            className="inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline focus-visible:underline"
                                        >
                                            Set prices
                                        </Link>
                                    </div>

                                    {/* Status Pill */}
                                    <div className="lg:pl-2">
                                        <ProductListStatus active={p.is_active} />
                                    </div>

                                    {/* Stock 3-Segment Progress Indicator */}
                                    <div className="flex items-center gap-2.5">
                                        <div className="flex items-center gap-1">
                                            {[1, 2, 3].map((step) => (
                                                <span
                                                    key={step}
                                                    className={`h-1.5 w-3.5 rounded-full ${
                                                        step <= barCount
                                                            ? isLow
                                                                ? 'bg-admin-warning'
                                                                : 'bg-admin-accent'
                                                            : 'bg-admin-ink/20'
                                                    }`}
                                                />
                                            ))}
                                        </div>
                                        <span className="text-admin-ink truncate text-[14px] font-semibold tabular-nums">
                                            {totalStock} units
                                        </span>
                                    </div>

                                    {/* Actions */}
                                    <div className="flex items-center justify-end gap-1">
                                        <ViewButton
                                            href={`/admin/products/${p.id}`}
                                            label={`View ${p.name}`}
                                            title="View product, variants & batches"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => openEdit(p)}
                                            aria-label={`Edit ${p.name}`}
                                            title="Edit product"
                                            className={`${productListActionClass} text-admin-muted hover:text-admin-ink`}
                                        >
                                            <Edit2
                                                aria-hidden="true"
                                                className="size-4"
                                            />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(p)}
                                            aria-label={`Delete ${p.name}`}
                                            className={`${productListActionClass} text-admin-danger/90 hover:text-admin-danger`}
                                        >
                                            <Trash2
                                                aria-hidden="true"
                                                className="size-4"
                                            />
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                <ProductPagination page={products} />
            </section>

            <AdminModal
                open={modalOpen}
                onClose={closeWizard}
                ariaLabel={editing ? 'Edit product' : 'New product'}
                maxWidthClass="max-w-4xl"
                className="h-[min(46rem,94dvh)]! max-h-[94dvh]!"
                closeOnOutsidePress={false}
            >
                <div className="admin-dialog-head border-admin-line flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="admin-dialog-icon admin-glass-pill hidden size-8 shrink-0 items-center justify-center rounded-lg sm:flex">
                            <Package
                                aria-hidden="true"
                                className="text-admin-muted size-4"
                            />
                        </span>
                        <h2 className="text-admin-ink min-w-0 truncate text-base font-semibold">
                            {editing ? `Edit ${editing.name}` : 'Add product'}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={closeWizard}
                        disabled={submitting}
                        aria-label="Close product wizard"
                        className="admin-dialog-close admin-glass-pill shrink-0"
                    >
                        <X aria-hidden="true" size={15} />
                    </button>
                </div>

                <ProductWizardSteps
                    steps={productSteps}
                    current={step}
                    onChange={goToStep}
                    disabled={submitting}
                />

                <form
                    ref={wizardForm}
                    id="product-modal-form"
                    onSubmit={handleSubmit}
                    onChange={(event) => {
                        if (
                            event.target instanceof HTMLInputElement ||
                            event.target instanceof HTMLTextAreaElement
                        ) {
                            clearError(
                                event.target.name.replace(
                                    /\[([^\]]+)\]/g,
                                    '.$1',
                                ),
                            );
                        }
                    }}
                    noValidate
                    aria-busy={submitting}
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5"
                >
                    <h3
                        id="product-step-heading"
                        tabIndex={-1}
                        className="text-admin-ink mb-4 text-lg font-semibold"
                    >
                        {productSteps[stepIndex].title}
                    </h3>
                    {stepError && (
                        <p
                            role="alert"
                            className="border-admin-danger/40 text-admin-danger mb-4 rounded-lg border px-3 py-2 text-sm"
                        >
                            {stepError}
                        </p>
                    )}
                    <fieldset
                        disabled={submitting}
                        className="min-w-0 space-y-4"
                    >
                        {step === 'details' && (
                            <>
                                <p className="text-admin-muted text-sm">
                                    Arabic is optional. The storefront shows the
                                    English text when an Arabic field is blank.
                                </p>
                                <BilingualTextPair
                                    required
                                    english={{
                                        name: 'name',
                                        label: 'Product name',
                                        value: formName,
                                        maxLength: 200,
                                        onChange: setFormName,
                                        error: formErrors.name,
                                    }}
                                    arabic={{
                                        name: 'name_ar',
                                        label: 'Product name',
                                        value: arabic.name_ar,
                                        maxLength: 200,
                                        onChange: (value) =>
                                            changeArabic('name_ar', value),
                                        error: formErrors.name_ar,
                                    }}
                                />
                                <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
                                    {(
                                        [
                                            {
                                                id: 'brand',
                                                label: 'Brand',
                                                value: formBrandId,
                                                selectedLabel: formBrandLabel,
                                                setValue: setFormBrandId,
                                                setLabel: setFormBrandLabel,
                                            },
                                            {
                                                id: 'category',
                                                label: 'Category',
                                                value: formCategoryId,
                                                selectedLabel:
                                                    formCategoryLabel,
                                                setValue: setFormCategoryId,
                                                setLabel: setFormCategoryLabel,
                                            },
                                        ] as const
                                    ).map(
                                        ({
                                            id,
                                            label,
                                            value,
                                            selectedLabel,
                                            setValue,
                                            setLabel,
                                        }) => {
                                            const error =
                                                formErrors[id + '_id'];
                                            return (
                                                <div
                                                    className="min-w-0 space-y-1.5"
                                                    key={id}
                                                >
                                                    <label
                                                        htmlFor={'choice-' + id}
                                                        className="text-admin-ink block text-[13px] font-medium"
                                                    >
                                                        {label} *
                                                    </label>
                                                    <ChoiceDropdown
                                                        id={'choice-' + id}
                                                        name={id + '_id'}
                                                        label={label}
                                                        source={
                                                            id === 'brand'
                                                                ? '/admin/options/brands'
                                                                : '/admin/options/categories'
                                                        }
                                                        value={value}
                                                        selectedLabel={
                                                            selectedLabel
                                                        }
                                                        onChange={(
                                                            next,
                                                            choice,
                                                        ) => {
                                                            setValue(next);
                                                            setLabel(
                                                                choice?.label,
                                                            );
                                                            clearError(
                                                                id + '_id',
                                                            );
                                                        }}
                                                        required
                                                        aria-invalid={Boolean(
                                                            error,
                                                        )}
                                                        aria-describedby={
                                                            error
                                                                ? 'choice-' +
                                                                  id +
                                                                  '-error'
                                                                : undefined
                                                        }
                                                        className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                                                    />
                                                    {error && (
                                                        <p
                                                            id={
                                                                'choice-' +
                                                                id +
                                                                '-error'
                                                            }
                                                            className="text-admin-danger text-sm"
                                                        >
                                                            {error}
                                                        </p>
                                                    )}
                                                </div>
                                            );
                                        },
                                    )}
                                </div>
                                <BilingualTextPair
                                    multiline
                                    english={{
                                        name: 'description',
                                        label: 'Description',
                                        value: formDescription,
                                        onChange: setFormDescription,
                                        error: formErrors.description,
                                    }}
                                    arabic={{
                                        name: 'description_ar',
                                        label: 'Description',
                                        value: arabic.description_ar,
                                        maxLength: 16000,
                                        onChange: (value) =>
                                            changeArabic(
                                                'description_ar',
                                                value,
                                            ),
                                        error: formErrors.description_ar,
                                    }}
                                />
                                <BilingualTextPair
                                    english={{
                                        name: 'badge',
                                        label: 'Product badge',
                                        value: formBadge,
                                        maxLength: 80,
                                        onChange: setFormBadge,
                                        error: formErrors.badge,
                                    }}
                                    arabic={{
                                        name: 'badge_ar',
                                        label: 'Product badge',
                                        value: arabic.badge_ar,
                                        maxLength: 80,
                                        onChange: (value) =>
                                            changeArabic('badge_ar', value),
                                        error: formErrors.badge_ar,
                                    }}
                                />
                            </>
                        )}

                        {step === 'food' && (
                            <FoodInformationFields
                                value={foodInformation}
                                onChange={(field, value) =>
                                    setFoodInformation((previous) => ({
                                        ...previous,
                                        [field]: value,
                                    }))
                                }
                                arabic={arabic}
                                onArabicChange={changeArabic}
                                origins={originOptions}
                                errors={formErrors}
                            />
                        )}

                        {step === 'variants' && (
                            <div>
                                <div className="mb-2.5 flex items-center justify-between">
                                    <span className="text-admin-muted text-sm font-medium">
                                        Variants ({formVariants.length})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={addVariantRow}
                                        className="admin-glass-pill flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-sm font-semibold"
                                    >
                                        <Plus
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                        Add variant
                                    </button>
                                </div>

                                {formVariants.length > 1 && (
                                    <div className="mb-3 space-y-1.5">
                                        <label
                                            htmlFor="catalogue-default-variant"
                                            className="text-admin-ink block text-[13px] font-medium"
                                        >
                                            Default variant
                                        </label>
                                        <ChoiceDropdown
                                            id="catalogue-default-variant"
                                            label="Default variant"
                                            value={formVariants.findIndex(
                                                (variant) => variant.is_default,
                                            )}
                                            options={formVariants.map(
                                                (variant, index) => ({
                                                    value: String(index),
                                                    label:
                                                        variant.name ||
                                                        `Variant ${index + 1}`,
                                                }),
                                            )}
                                            onChange={(index) =>
                                                updateVariant(
                                                    Number(index),
                                                    'is_default',
                                                    true,
                                                )
                                            }
                                            searchable={formVariants.length > 6}
                                            className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                                        />
                                    </div>
                                )}
                                <div className="space-y-4">
                                    {formVariants.map((v, idx) => {
                                        const prefix = `catalogue-variant-${idx}`;
                                        const skuError =
                                            formErrors[`variants.${idx}.sku`];
                                        const input =
                                            'admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm';
                                        return (
                                            <fieldset
                                                key={
                                                    v.id ??
                                                    v.imageKey ??
                                                    'initial-variant'
                                                }
                                                className="border-admin-line space-y-3 rounded-xl border p-3"
                                            >
                                                <legend className="text-admin-ink px-1 text-sm font-semibold">
                                                    Variant {idx + 1}
                                                </legend>
                                                <div className="text-admin-ink min-w-0 space-y-1.5 text-[13px] font-medium sm:max-w-[calc(50%-0.625rem)]">
                                                    <label
                                                        htmlFor={`${prefix}-sku`}
                                                    >
                                                        SKU
                                                    </label>
                                                    <input
                                                        type="text"
                                                        id={`${prefix}-sku`}
                                                        required
                                                        name={`variants[${idx}][sku]`}
                                                        placeholder="MA-M048…"
                                                        aria-invalid={Boolean(
                                                            skuError,
                                                        )}
                                                        aria-describedby={
                                                            skuError
                                                                ? `${prefix}-sku-error`
                                                                : undefined
                                                        }
                                                        spellCheck={false}
                                                        autoComplete="off"
                                                        autoCapitalize="characters"
                                                        maxLength={64}
                                                        value={v.sku}
                                                        onChange={(event) =>
                                                            updateVariant(
                                                                idx,
                                                                'sku',
                                                                event.target
                                                                    .value,
                                                            )
                                                        }
                                                        className={input}
                                                    />
                                                    {skuError && (
                                                        <span
                                                            id={`${prefix}-sku-error`}
                                                            role="alert"
                                                            className="text-admin-danger block text-sm"
                                                        >
                                                            {skuError}
                                                        </span>
                                                    )}
                                                </div>
                                                <BilingualTextPair
                                                    required
                                                    english={{
                                                        name: `variants[${idx}][name]`,
                                                        label: 'Variant name',
                                                        value: v.name,
                                                        maxLength: 150,
                                                        onChange: (value) =>
                                                            updateVariant(
                                                                idx,
                                                                'name',
                                                                value,
                                                            ),
                                                        error: formErrors[
                                                            `variants.${idx}.name`
                                                        ],
                                                    }}
                                                    arabic={{
                                                        name: `variants[${idx}][name_ar]`,
                                                        label: 'Variant name',
                                                        value: v.name_ar,
                                                        maxLength: 150,
                                                        onChange: (value) =>
                                                            updateVariant(
                                                                idx,
                                                                'name_ar',
                                                                value,
                                                            ),
                                                        error: formErrors[
                                                            `variants.${idx}.name_ar`
                                                        ],
                                                    }}
                                                />
                                                <div className="border-admin-line border-t pt-3">
                                                    <SkuPackagingFields
                                                        prefix={prefix}
                                                        value={v}
                                                        onChange={(field, value) => {
                                                            updateVariant(idx, field, value);
                                                            if (field === 'retail_unit') {
                                                                clearError(`variants.${idx}.retail_unit`);
                                                                if (value === 'piece') {
                                                                    clearError(`variants.${idx}.units_per_pack`);
                                                                    clearError(`variants.${idx}.unit_weight_grams`);
                                                                }
                                                            }
                                                        }}
                                                        errors={formErrors}
                                                        errorPrefix={`variants.${idx}.`}
                                                    />
                                                </div>
                                                <CountryPriceFields
                                                    countries={pricingCountries}
                                                    variant={v}
                                                    errors={formErrors}
                                                    namePrefix={`variants[${idx}][market_prices]`}
                                                    errorPrefix={`variants.${idx}.market_prices`}
                                                    disabled={submitting}
                                                    onChange={(code, amounts) =>
                                                        setFormVariants(
                                                            (rows) =>
                                                                rows.map(
                                                                    (row, i) =>
                                                                        i ===
                                                                        idx
                                                                            ? {
                                                                                  ...row,
                                                                                  priceEdits:
                                                                                      {
                                                                                          ...row.priceEdits,
                                                                                          [code]: amounts,
                                                                                      },
                                                                              }
                                                                            : row,
                                                                ),
                                                        )
                                                    }
                                                />
                                                {formVariants.length > 1 && (
                                                    <div className="flex justify-end">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                removeVariantRow(
                                                                    idx,
                                                                )
                                                            }
                                                            aria-label={`Remove variant ${idx + 1}`}
                                                            className="text-admin-danger hover:bg-admin-ink/10 flex size-11 cursor-pointer items-center justify-center rounded-lg"
                                                        >
                                                            <Trash2
                                                                aria-hidden="true"
                                                                className="size-4"
                                                            />
                                                        </button>
                                                    </div>
                                                )}
                                            </fieldset>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {step === 'photos' && (
                            <>
                                <ProductGalleryEditor
                                    key={editing?.id ?? 'new'}
                                    headingId="product-step-heading"
                                    mode={galleryMode}
                                    images={(editing?.attachments ?? []).filter(
                                        (image) =>
                                            !removedImages.includes(image.id),
                                    )}
                                    variants={formVariants}
                                    sharedUploads={sharedUploads}
                                    uploadLimits={imageUploadLimits}
                                    onModeChange={setFormImageMode}
                                    onUploadsChange={(index, images) => {
                                        setImageError(undefined);
                                        if (index === null) {
                                            setSharedUploads(images);
                                        } else {
                                            setFormVariants((current) =>
                                                current.map((variant, i) =>
                                                    i === index
                                                        ? { ...variant, images }
                                                        : variant,
                                                ),
                                            );
                                        }
                                    }}
                                    onRemove={(id) =>
                                        setRemovedImages((current) => [
                                            ...current,
                                            id,
                                        ])
                                    }
                                    error={imageError}
                                    disabled={submitting}
                                />

                                {galleryMode === 'shared' &&
                                    photoOptions.length > 0 && (
                                        <section className="admin-modal-section flex flex-wrap items-end gap-3 p-3.5">
                                            <div className="min-w-0 flex-1 basis-52 space-y-1.5">
                                                <label
                                                    htmlFor="product-photo"
                                                    className="text-admin-ink block text-[13px] font-medium"
                                                >
                                                    Cover photo from library
                                                </label>
                                                <ChoiceDropdown
                                                    id="product-photo"
                                                    label="Cover photo from library"
                                                    options={[
                                                        {
                                                            value: 'unchanged',
                                                            label: editing
                                                                ? 'Keep current cover'
                                                                : 'Choose a cover photo',
                                                        },
                                                        ...photoOptions,
                                                    ]}
                                                    value={
                                                        productPhoto ||
                                                        'unchanged'
                                                    }
                                                    onChange={(path) =>
                                                        setProductPhoto(
                                                            path === 'unchanged'
                                                                ? ''
                                                                : path,
                                                        )
                                                    }
                                                    renderItem={(option) =>
                                                        option.value ===
                                                        'unchanged' ? (
                                                            option.label
                                                        ) : (
                                                            <span className="flex min-w-0 items-center gap-2">
                                                                <CatalogueImage
                                                                    name=""
                                                                    src={
                                                                        option.value
                                                                    }
                                                                    className="size-11"
                                                                />
                                                                <span className="break-all">
                                                                    {
                                                                        option.label
                                                                    }
                                                                </span>
                                                            </span>
                                                        )
                                                    }
                                                    className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                                                    aria-invalid={Boolean(
                                                        formErrors.product_photo,
                                                    )}
                                                />
                                                {formErrors.product_photo && (
                                                    <p
                                                        role="alert"
                                                        className="text-admin-danger text-sm"
                                                    >
                                                        {
                                                            formErrors.product_photo
                                                        }
                                                    </p>
                                                )}
                                            </div>
                                            {productPhoto && (
                                                <CatalogueImage
                                                    name="Selected cover photo"
                                                    src={productPhoto}
                                                    className="size-16 shrink-0 rounded-lg object-contain"
                                                />
                                            )}
                                        </section>
                                    )}
                            </>
                        )}

                        {step === 'storefront' && (
                            <>
                                {productSearchFields.map(
                                    ({ name, label, help }) => {
                                        const arabicName =
                                            `${name}_ar` as const;
                                        return (
                                            <BilingualTextPair
                                                key={name}
                                                multiline
                                                hint={help}
                                                english={{
                                                    name,
                                                    label,
                                                    value: formSearch[name],
                                                    maxLength: 1000,
                                                    onChange: (value) =>
                                                        setFormSearch(
                                                            (previous) => ({
                                                                ...previous,
                                                                [name]: value,
                                                            }),
                                                        ),
                                                    error: formErrors[name],
                                                }}
                                                arabic={{
                                                    name: arabicName,
                                                    label,
                                                    value: arabic[arabicName],
                                                    maxLength: 1000,
                                                    onChange: (value) =>
                                                        changeArabic(
                                                            arabicName,
                                                            value,
                                                        ),
                                                    error: formErrors[
                                                        arabicName
                                                    ],
                                                }}
                                            />
                                        );
                                    },
                                )}
                                <div>
                                    <div className="text-admin-ink mb-2.5 text-sm font-semibold">
                                        Visibility
                                    </div>
                                    <div className="admin-modal-section flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 text-sm">
                                        <div className="flex items-center gap-2.5">
                                            <GlassCheckbox
                                                checked={formActive}
                                                onChange={() =>
                                                    setFormActive(
                                                        (prev) => !prev,
                                                    )
                                                }
                                                ariaLabel="Active product"
                                            />
                                            <span className="text-[13px] font-medium text-[var(--text)]">
                                                Active on storefront
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2.5">
                                            <GlassCheckbox
                                                checked={formFeatured}
                                                onChange={() =>
                                                    setFormFeatured(
                                                        (prev) => !prev,
                                                    )
                                                }
                                                ariaLabel="Featured product"
                                            />
                                            <span className="text-[13px] font-medium text-[var(--text)]">
                                                Featured product
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}
                    </fieldset>
                </form>

                <div className="border-admin-line flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-4 py-3 sm:px-6">
                    <button
                        type="button"
                        onClick={
                            stepIndex === 0
                                ? closeWizard
                                : () => goToStep(stepIndex - 1)
                        }
                        disabled={submitting}
                        className="admin-glass-pill inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-sm font-semibold disabled:opacity-60 sm:px-4"
                    >
                        {stepIndex > 0 && (
                            <ChevronLeft aria-hidden="true" size={16} />
                        )}
                        {stepIndex === 0 ? 'Cancel' : 'Back'}
                    </button>
                    <button
                        type="submit"
                        form="product-modal-form"
                        disabled={submitting}
                        className="admin-btn-primary inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-sm font-semibold disabled:opacity-60 sm:px-4"
                    >
                        {submitting
                            ? editing
                                ? 'Saving…'
                                : 'Creating…'
                            : lastStep
                              ? editing
                                  ? 'Save changes'
                                  : 'Create product'
                              : `Next: ${productSteps[stepIndex + 1].label.toLowerCase()}`}
                        {!lastStep && (
                            <ChevronRight aria-hidden="true" size={16} />
                        )}
                    </button>
                </div>
            </AdminModal>
        </>
    );
}
