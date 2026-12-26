import {
    AdminTab,
    AdminTabsList,
    AdminTabsPanel,
} from '@/components/admin/admin-tabs';
import { Tabs } from '@ui-sdk/react/tabs';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    Boxes,
    Edit2,
    Layers,
    Plus,
    Search,
    Trash2,
    X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AdminModal } from '@/components/admin/admin-modal';

type StockRow = {
    id: number;
    product_variant_id: number;
    sellable_quantity: number;
    low_stock_threshold: number;
    variant?: {
        id: number;
        sku: string;
        name: string;
        product?: {
            id: number;
            name: string;
            brand?: { name: string } | null;
        } | null;
    } | null;
};

type BatchRow = {
    id: number;
    product_variant_id: number;
    batch_number: string;
    quantity: number;
    manufactured_at: string | null;
    expires_at: string | null;
    variant?: {
        id: number;
        sku: string;
        name: string;
        product?: {
            id: number;
            name: string;
            brand?: { name: string } | null;
        } | null;
    } | null;
};

type VariantOption = {
    id: number;
    sku: string;
    name: string;
    product?: { id: number; name: string } | null;
};

type Pagination<T> = {
    data: T[];
    links: { url: string | null; label: string; active: boolean }[];
    total: number;
};

type Props = {
    stocks: Pagination<StockRow>;
    batches: Pagination<BatchRow>;
    defaultVariant: VariantOption | null;
    warehouseId: string;
    warehouseName: string | null;
    today: string;
    filters: {
        search: string;
        filter: string;
    };
};

const batchFilters = ['expiring', 'expired', 'unverified'];

export default function AdminInventory({
    stocks,
    batches,
    defaultVariant,
    warehouseId,
    warehouseName,
    today,
    filters,
}: Props) {
    const [tab, setTab] = useState<'stocks' | 'batches'>(
        batchFilters.includes(filters.filter) ? 'batches' : 'stocks',
    );
    const [search, setSearch] = useState(filters.search ?? '');

    const [stockModal, setStockModal] = useState<StockRow | null>(null);
    const [stockThreshold, setStockThreshold] = useState(5);

    const [batchModalOpen, setBatchModalOpen] = useState(false);
    const [editingBatch, setEditingBatch] = useState<BatchRow | null>(null);
    const [batchVariantId, setBatchVariantId] = useState<string>(
        String(defaultVariant?.id ?? ''),
    );
    const [batchNumber, setBatchNumber] = useState('');
    const [batchQty, setBatchQty] = useState(10);
    const [manufacturedAt, setManufacturedAt] = useState('');
    const [expiresAt, setExpiresAt] = useState('');
    const [saving, setSaving] = useState(false);

    const applyFilters = (overrides: Partial<Props['filters']> = {}) => {
        if (overrides.filter === 'low_stock') setTab('stocks');
        if (overrides.filter && batchFilters.includes(overrides.filter))
            setTab('batches');
        router.get(
            '/admin/inventory',
            { ...filters, search, ...overrides },
            { preserveState: true, replace: true },
        );
    };

    const openEditStock = (s: StockRow) => {
        setStockModal(s);
        setStockThreshold(s.low_stock_threshold);
    };

    const submitStock = (e: FormEvent) => {
        e.preventDefault();
        if (!stockModal) return;
        setSaving(true);
        router.put(
            `/admin/inventory/stocks/${stockModal.id}`,
            {
                low_stock_threshold: stockThreshold,
            },
            {
                onSuccess: () => {
                    toast.success('Threshold updated');
                    setStockModal(null);
                },
                onError: (errors) => toast.error(Object.values(errors)[0]),
                onFinish: () => setSaving(false),
            },
        );
    };

    const openCreateBatch = () => {
        setEditingBatch(null);
        setBatchVariantId(String(defaultVariant?.id ?? ''));
        setBatchNumber('');
        setBatchQty(1);
        setManufacturedAt('');
        setExpiresAt('');
        setBatchModalOpen(true);
    };

    const openEditBatch = (b: BatchRow) => {
        setEditingBatch(b);
        setBatchVariantId(String(b.product_variant_id));
        setBatchNumber(b.batch_number);
        setBatchQty(b.quantity);
        setManufacturedAt(b.manufactured_at?.slice(0, 10) ?? '');
        setExpiresAt(b.expires_at?.slice(0, 10) ?? '');
        setBatchModalOpen(true);
    };

    const submitBatch = (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        router.visit(
            editingBatch
                ? `/admin/inventory/batches/${editingBatch.id}`
                : '/admin/inventory/batches',
            {
                method: editingBatch ? 'put' : 'post',
                data: {
                    warehouse_id: Number(warehouseId),
                    product_variant_id: Number(batchVariantId),
                    batch_number: batchNumber,
                    quantity: batchQty,
                    manufactured_at: manufacturedAt || null,
                    expires_at: expiresAt,
                },
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    toast.success(
                        editingBatch ? 'Batch updated' : 'Batch added',
                    );
                    setBatchModalOpen(false);
                    setTab('batches');
                },
                onError: (errors) => toast.error(Object.values(errors)[0]),
                onFinish: () => setSaving(false),
            },
        );
    };

    const deleteBatch = (batch: BatchRow) => {
        if (
            !window.confirm(
                `Remove batch ${batch.batch_number} from ${warehouseName}?`,
            )
        )
            return;
        router.delete(`/admin/inventory/batches/${batch.id}`, {
            preserveScroll: true,
            onSuccess: () => toast.success('Batch removed'),
            onError: (errors) => toast.error(Object.values(errors)[0]),
        });
    };

    return (
        <>
            <Head title="Inventory & Batches" />

            <Tabs
                value={tab}
                onValueChange={(value) => {
                    if (value === 'stocks' || value === 'batches')
                        setTab(value);
                }}
                className="flex min-h-full flex-col gap-4"
            >
                <section className="admin-glass-card flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="flex items-center gap-3">
                        <AdminTabsList aria-label="Inventory view">
                            <AdminTab value="stocks">
                                <Boxes
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                                Stock ({stocks.total})
                            </AdminTab>
                            <AdminTab value="batches">
                                <Layers
                                    className="size-3.5"
                                    aria-hidden="true"
                                />
                                Batches ({batches.total})
                            </AdminTab>
                        </AdminTabsList>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <form
                            onSubmit={(event) => {
                                event.preventDefault();
                                applyFilters();
                            }}
                            className="flex flex-wrap items-center gap-2"
                        >
                            <div className="focus-field admin-glass-input flex h-9 w-52 items-center gap-2 rounded-full px-3">
                                <Search
                                    aria-hidden="true"
                                    className="size-3.5 shrink-0 text-admin-subtle"
                                />
                                <input
                                    type="search"
                                    name="search"
                                    aria-label="Search inventory"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search inventory…"
                                    className="w-full bg-transparent text-xs outline-none placeholder:text-admin-subtle"
                                />
                            </div>

                            <ChoiceDropdown
                                value={filters.filter}
                                onChange={(filter) => applyFilters({ filter })}
                                className="admin-glass-input h-9 rounded-full px-3 text-xs"
                                label="Inventory filter"
                                id="choice-inventory-filter"
                                options={[
                                    { value: 'all', label: 'All items' },
                                    { value: 'low_stock', label: 'Low stock' },
                                    {
                                        value: 'expiring',
                                        label: 'Expiring within 6 months',
                                    },
                                    { value: 'expired', label: 'Expired' },
                                    {
                                        value: 'unverified',
                                        label: 'Missing expiry',
                                    },
                                ]}
                            />
                        </form>

                        <button
                            type="button"
                            onClick={openCreateBatch}
                            disabled={!warehouseId || !defaultVariant}
                            className="admin-btn-primary flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-admin-accent px-4 text-xs font-medium text-admin-on-accent shadow-sm transition-transform active:scale-[0.97]"
                        >
                            <Plus className="size-4" />
                            Add batch
                        </button>
                    </div>
                </section>

                <section className="admin-glass-card flex-1 overflow-x-auto p-4">
                    <AdminTabsPanel value="stocks">
                        <table className="w-full text-left text-sm sm:min-w-[620px]">
                            <thead>
                                <tr className="border-b border-admin-line text-xs text-admin-subtle">
                                    <th className="pb-3 font-medium">
                                        Product / Variant
                                    </th>
                                    <th className="hidden pb-3 font-medium sm:table-cell">
                                        SKU
                                    </th>
                                    <th className="pb-3 font-medium">
                                        Sellable units
                                    </th>
                                    <th className="hidden pb-3 font-medium sm:table-cell">
                                        Threshold
                                    </th>
                                    <th className="hidden pb-3 font-medium sm:table-cell">
                                        Health
                                    </th>
                                    <th className="pb-3 text-right font-medium">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-admin-line">
                                {stocks.data.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="py-8 text-admin-muted"
                                        >
                                            No stock records match this
                                            warehouse and filter.
                                        </td>
                                    </tr>
                                )}
                                {stocks.data.map((s) => {
                                    const isLow =
                                        s.sellable_quantity <=
                                        s.low_stock_threshold;
                                    return (
                                        <tr
                                            key={s.id}
                                            className="transition-colors hover:bg-admin-ink/[0.04]"
                                        >
                                            <td className="py-3 pr-2">
                                                <div className="font-medium wrap-anywhere text-admin-ink">
                                                    {s.variant?.product?.name ??
                                                        'Product'}
                                                </div>
                                                <div className="text-xs text-admin-subtle">
                                                    {
                                                        s.variant?.product
                                                            ?.brand?.name
                                                    }{' '}
                                                    · {s.variant?.name}
                                                </div>
                                                <span className="text-xs wrap-anywhere text-admin-muted sm:hidden">
                                                    {s.variant?.sku}
                                                </span>
                                            </td>
                                            <td className="hidden py-3 text-xs text-admin-muted sm:table-cell">
                                                {s.variant?.sku}
                                            </td>
                                            <td className="py-3 font-semibold text-admin-ink tabular-nums">
                                                {s.sellable_quantity}
                                                {isLow && (
                                                    <span className="block text-xs font-medium text-admin-danger sm:hidden">
                                                        Low stock
                                                    </span>
                                                )}
                                            </td>
                                            <td className="hidden py-3 text-admin-muted sm:table-cell">
                                                {s.low_stock_threshold}
                                            </td>
                                            <td className="hidden py-3 sm:table-cell">
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                                        isLow
                                                            ? 'bg-admin-danger/20 text-admin-danger'
                                                            : 'bg-admin-positive/20 text-admin-positive'
                                                    }`}
                                                >
                                                    {isLow && (
                                                        <AlertTriangle
                                                            aria-hidden="true"
                                                            className="size-3"
                                                        />
                                                    )}
                                                    {isLow
                                                        ? 'Low Stock'
                                                        : 'Healthy'}
                                                </span>
                                            </td>
                                            <td className="py-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        openEditStock(s)
                                                    }
                                                    aria-label={`Edit threshold for ${s.variant?.sku}`}
                                                    className="admin-glass-pill inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs text-admin-muted"
                                                >
                                                    <Edit2
                                                        aria-hidden="true"
                                                        className="size-3"
                                                    />
                                                    <span className="hidden sm:inline">
                                                        Threshold
                                                    </span>
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>

                        {stocks.links.length > 3 && (
                            <div className="mt-4 flex flex-wrap justify-end gap-1.5">
                                {stocks.links.map((link, idx) => (
                                    <Link
                                        key={idx}
                                        href={link.url ?? '#'}
                                        preserveScroll
                                        preserveState
                                        className={`rounded-full px-3 py-1.5 text-xs ${
                                            link.active
                                                ? 'bg-admin-accent font-medium text-admin-on-accent'
                                                : link.url
                                                  ? 'admin-glass-pill text-admin-muted'
                                                  : 'pointer-events-none text-admin-subtle'
                                        }`}
                                        dangerouslySetInnerHTML={{
                                            __html: link.label,
                                        }}
                                    />
                                ))}
                            </div>
                        )}
                    </AdminTabsPanel>
                    <AdminTabsPanel value="batches">
                        <table className="w-full text-left text-sm md:min-w-[660px]">
                            <thead>
                                <tr className="border-b border-admin-line text-xs text-admin-subtle">
                                    <th className="pb-3 font-medium">
                                        Batch #
                                    </th>
                                    <th className="hidden pb-3 font-medium md:table-cell">
                                        Product / Variant
                                    </th>
                                    <th className="hidden pb-3 font-medium md:table-cell">
                                        Qty
                                    </th>
                                    <th className="hidden pb-3 font-medium md:table-cell">
                                        Manufactured
                                    </th>
                                    <th className="pb-3 font-medium">
                                        Expires
                                    </th>
                                    <th className="pb-3 text-right font-medium">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-admin-line">
                                {batches.data.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="py-8 text-admin-muted"
                                        >
                                            No batches match this warehouse and
                                            filter.
                                        </td>
                                    </tr>
                                )}
                                {batches.data.map((b) => (
                                    <tr
                                        key={b.id}
                                        className="transition-colors hover:bg-admin-ink/[0.04]"
                                    >
                                        <td className="py-3 pr-2">
                                            <span className="text-xs font-semibold wrap-anywhere text-admin-ink">
                                                {b.batch_number}
                                            </span>
                                            <div className="text-xs wrap-anywhere text-admin-muted md:hidden">
                                                {b.variant?.product?.name}
                                            </div>
                                            <span className="text-xs text-admin-muted tabular-nums md:hidden">
                                                {b.quantity} units
                                            </span>
                                        </td>
                                        <td className="hidden py-3 md:table-cell">
                                            <div className="font-medium text-admin-ink">
                                                {b.variant?.product?.name ??
                                                    'Product'}
                                            </div>
                                            <div className="text-xs text-admin-subtle">
                                                {b.variant?.sku} ·{' '}
                                                {b.variant?.name}
                                            </div>
                                        </td>
                                        <td className="hidden py-3 font-semibold text-admin-ink tabular-nums md:table-cell">
                                            {b.quantity}
                                        </td>
                                        <td className="hidden py-3 text-xs text-admin-muted md:table-cell">
                                            {b.manufactured_at?.slice(0, 10) ??
                                                '—'}
                                        </td>
                                        <td className="py-3 pr-1 text-xs whitespace-nowrap text-admin-ink tabular-nums">
                                            {b.expires_at?.slice(0, 10) ??
                                                'Missing expiry'}
                                            {b.expires_at &&
                                                b.expires_at.slice(0, 10) <
                                                    today && (
                                                    <span className="block font-medium text-admin-danger sm:ml-2 sm:inline">
                                                        Expired
                                                    </span>
                                                )}
                                        </td>
                                        <td className="py-3">
                                            <div className="flex justify-end gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        openEditBatch(b)
                                                    }
                                                    aria-label={`Edit batch ${b.batch_number}`}
                                                    className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full text-admin-muted"
                                                >
                                                    <Edit2
                                                        aria-hidden="true"
                                                        className="size-3.5"
                                                    />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        deleteBatch(b)
                                                    }
                                                    aria-label={`Delete batch ${b.batch_number}`}
                                                    className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full text-admin-danger"
                                                >
                                                    <Trash2
                                                        aria-hidden="true"
                                                        className="size-3.5"
                                                    />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        {batches.links.length > 3 && (
                            <div className="mt-4 flex flex-wrap justify-end gap-1.5">
                                {batches.links.map((link, idx) => (
                                    <Link
                                        key={idx}
                                        href={link.url ?? '#'}
                                        preserveScroll
                                        preserveState
                                        className={`rounded-full px-3 py-1.5 text-xs ${
                                            link.active
                                                ? 'bg-admin-accent font-medium text-admin-on-accent'
                                                : link.url
                                                  ? 'admin-glass-pill text-admin-muted'
                                                  : 'pointer-events-none text-admin-subtle'
                                        }`}
                                        dangerouslySetInnerHTML={{
                                            __html: link.label,
                                        }}
                                    />
                                ))}
                            </div>
                        )}
                    </AdminTabsPanel>
                </section>
            </Tabs>

            <AdminModal
                open={Boolean(stockModal)}
                onClose={() => setStockModal(null)}
                ariaLabel="Edit low stock threshold"
                maxWidthClass="max-w-sm"
                className="p-6"
            >
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-[var(--text)]">
                        Low stock threshold
                    </h2>
                    <button
                        type="button"
                        onClick={() => setStockModal(null)}
                        aria-label="Close threshold dialog"
                        className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                <form onSubmit={submitStock} className="space-y-4">
                    <div className="text-xs text-[var(--text-muted)]">
                        {stockModal?.variant?.product?.name} (
                        {stockModal?.variant?.sku}) · {warehouseName}
                    </div>

                    <div>
                        <label
                            htmlFor="stock-threshold"
                            className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
                        >
                            Low stock threshold
                        </label>
                        <input
                            type="number"
                            min={0}
                            required
                            id="stock-threshold"
                            name="low_stock_threshold"
                            value={stockThreshold}
                            onChange={(e) =>
                                setStockThreshold(Number(e.target.value))
                            }
                            className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setStockModal(null)}
                            className="admin-glass-pill h-10 cursor-pointer rounded-xl px-4 text-sm"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="admin-btn-primary h-10 cursor-pointer rounded-xl px-5 text-sm font-semibold"
                        >
                            {saving ? 'Saving…' : 'Save threshold'}
                        </button>
                    </div>
                </form>
            </AdminModal>

            <AdminModal
                open={batchModalOpen}
                onClose={() => setBatchModalOpen(false)}
                ariaLabel={editingBatch ? 'Edit batch' : 'Add batch'}
                maxWidthClass="max-w-md"
                className="p-6"
            >
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-[var(--text)]">
                        {editingBatch ? 'Edit Batch' : 'New Batch'}
                    </h2>
                    <button
                        type="button"
                        onClick={() => setBatchModalOpen(false)}
                        aria-label="Close batch dialog"
                        className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                <form onSubmit={submitBatch} className="space-y-4">
                    <p className="text-sm text-admin-muted">{warehouseName}</p>
                    {!editingBatch && (
                        <div>
                            <label
                                htmlFor="choice-product-variant"
                                className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
                            >
                                Product variant
                            </label>
                            <ChoiceDropdown
                                required
                                value={batchVariantId}
                                onChange={(value) => setBatchVariantId(value)}
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                                label="Product variant"
                                id="choice-product-variant"
                                source="/admin/options/variants"
                                selectedLabel={
                                    String(defaultVariant?.id) ===
                                        batchVariantId && defaultVariant
                                        ? `${defaultVariant.sku} — ${defaultVariant.product?.name} (${defaultVariant.name})`
                                        : undefined
                                }
                            />
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label
                                htmlFor="inventory-batch_number"
                                className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
                            >
                                Batch number
                            </label>
                            <input
                                type="text"
                                required
                                id="inventory-batch_number"
                                name="batch_number"
                                value={batchNumber}
                                onChange={(e) => setBatchNumber(e.target.value)}
                                placeholder="LOT-2026-01…"
                                spellCheck={false}
                                autoComplete="off"
                                maxLength={100}
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                            />
                        </div>
                        <div>
                            <label
                                htmlFor="inventory-quantity"
                                className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
                            >
                                Quantity
                            </label>
                            <input
                                type="number"
                                min={editingBatch ? 0 : 1}
                                required
                                id="inventory-quantity"
                                name="quantity"
                                value={batchQty}
                                onChange={(e) =>
                                    setBatchQty(Number(e.target.value))
                                }
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label
                                htmlFor="inventory-manufactured_at"
                                className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
                            >
                                Manufactured date
                            </label>
                            <input
                                type="date"
                                id="inventory-manufactured_at"
                                name="manufactured_at"
                                value={manufacturedAt}
                                onChange={(e) =>
                                    setManufacturedAt(e.target.value)
                                }
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                            />
                        </div>
                        <div>
                            <label
                                htmlFor="inventory-expires_at"
                                className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
                            >
                                Expiry date
                            </label>
                            <input
                                type="date"
                                required
                                min={manufacturedAt || undefined}
                                id="inventory-expires_at"
                                name="expires_at"
                                value={expiresAt}
                                onChange={(e) => setExpiresAt(e.target.value)}
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setBatchModalOpen(false)}
                            className="admin-glass-pill h-10 cursor-pointer rounded-xl px-4 text-sm"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="admin-btn-primary h-10 cursor-pointer rounded-xl px-5 text-sm font-semibold"
                        >
                            {saving
                                ? 'Saving…'
                                : editingBatch
                                  ? 'Save batch'
                                  : 'Create batch'}
                        </button>
                    </div>
                </form>
            </AdminModal>
        </>
    );
}
