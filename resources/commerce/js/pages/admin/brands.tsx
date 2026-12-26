import { ArabicField } from '@/components/admin/arabic-field';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { Edit2, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { BrandImage, type BrandImages } from '@/components/admin/brand-image';
import { CatalogueImageField } from '@/components/admin/catalogue-image-field';
import { ViewButton } from '@/components/admin/view-button';
import { AdminModal } from '@/components/admin/admin-modal';

type BrandRow = BrandImages & {
    id: number;
    name: string;
    name_ar?: string | null;
    description?: string | null;
    description_ar?: string | null;
    slug: string;
    is_featured: boolean;
    is_active: boolean;
    sort_order: number;
    products_count: number;
};

type PaginationLink = {
    url: string | null;
    label: string;
    active: boolean;
};

type Props = {
    brands: {
        data: BrandRow[];
        links: PaginationLink[];
        total: number;
    };
    filters: {
        search: string;
    };
};

export default function AdminBrands({ brands, filters }: Props) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<BrandRow | null>(null);

    const form = useForm(() => ({
        image: null as File | null,
        remove_image: false,
        name: '',
        name_ar: '',
        description: '',
        description_ar: '',
        slug: '',
        is_featured: false,
        is_active: true,
        sort_order: 0,
    }));

    const openCreate = () => {
        setEditing(null);
        form.reset();
        form.clearErrors();
        setModalOpen(true);
    };

    const openEdit = (brand: BrandRow) => {
        setEditing(brand);
        form.setData({
            image: null,
            remove_image: false,
            name: brand.name,
            name_ar: brand.name_ar ?? '',
            description: brand.description ?? '',
            description_ar: brand.description_ar ?? '',
            slug: brand.slug,
            is_featured: brand.is_featured,
            is_active: brand.is_active,
            sort_order: brand.sort_order,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const handleSearch = (e: FormEvent) => {
        e.preventDefault();
        router.get(
            '/admin/brands',
            { search },
            { preserveState: true, replace: true },
        );
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            ...data,
            ...(editing ? { _method: 'PUT' } : {}),
        }));
        form.post(editing ? `/admin/brands/${editing.id}` : '/admin/brands', {
            forceFormData: true,
            onSuccess: () => {
                toast.success(editing ? 'Brand updated' : 'Brand created');
                setModalOpen(false);
                form.reset();
            },
        });
    };

    const handleDelete = (brand: BrandRow) => {
        router.delete(`/admin/brands/${brand.id}`, {
            onSuccess: () => toast.success('Brand deleted'),
            onError: (errs) =>
                toast.error(errs.brand ?? 'Could not delete brand'),
        });
    };

    return (
        <>
            <Head title="Brands" />

            <div className="flex min-h-full flex-col gap-4">
                <section className="admin-glass-card flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                        <h1 className="text-[18px] font-medium text-admin-ink">
                            Brands
                        </h1>
                        <p className="mt-0.5 text-[13px] text-admin-muted">
                            {brands.total} brands in the catalogue
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <form
                            onSubmit={handleSearch}
                            className="focus-field admin-glass-input flex h-10 w-56 items-center gap-2 rounded-full px-3.5"
                        >
                            <Search className="size-4 shrink-0 text-admin-subtle" />
                            <input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search brands…"
                                className="w-full bg-transparent text-sm outline-none placeholder:text-admin-subtle"
                            />
                        </form>

                        <button
                            type="button"
                            onClick={openCreate}
                            className="admin-btn-primary flex h-10 cursor-pointer items-center gap-2 rounded-full bg-admin-accent px-4 text-sm font-medium text-admin-on-accent shadow-sm transition-transform active:scale-[0.97]"
                        >
                            <Plus className="size-4" />
                            Add brand
                        </button>
                    </div>
                </section>

                <section className="admin-glass-card flex flex-1 flex-col overflow-hidden p-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {brands.data.map((brand) => (
                            <div
                                key={brand.id}
                                className="admin-glass-subcard flex flex-col justify-between p-4"
                            >
                                <div className="flex items-center gap-2.5">
                                    <BrandImage
                                        name={brand.name}
                                        logo={brand.logo}
                                        catalogue_image={brand.catalogue_image}
                                    />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <h2 className="truncate text-base font-medium text-admin-ink">
                                                {brand.name}
                                            </h2>
                                            {brand.is_featured && (
                                                <Star className="size-3.5 shrink-0 fill-admin-warning text-admin-warning" />
                                            )}
                                        </div>
                                        <div className="mt-0.5 truncate text-xs text-admin-subtle">
                                            /{brand.slug}
                                        </div>
                                    </div>

                                    <span
                                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                            brand.is_active
                                                ? 'bg-admin-positive/20 text-admin-positive'
                                                : 'bg-admin-ink/10 text-admin-subtle'
                                        }`}
                                    >
                                        {brand.is_active ? 'Active' : 'Hidden'}
                                    </span>
                                </div>

                                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-admin-line pt-3">
                                    <span className="text-xs text-admin-muted">
                                        {brand.products_count} products
                                    </span>

                                    <div className="flex items-center gap-1.5">
                                        <ViewButton
                                            className="admin-glass-pill"
                                            href={`/admin/brands/${brand.id}`}
                                            label={`View ${brand.name}`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => openEdit(brand)}
                                            aria-label={`Edit ${brand.name}`}
                                            className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full text-admin-muted"
                                        >
                                            <Edit2 className="size-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(brand)}
                                            aria-label={`Delete ${brand.name}`}
                                            className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full text-admin-danger"
                                        >
                                            <Trash2 className="size-3.5" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {brands.links.length > 3 && (
                        <div className="mt-4 flex flex-wrap items-center justify-end gap-1.5 pt-2">
                            {brands.links.map((link, idx) => (
                                <Link
                                    key={idx}
                                    href={link.url ?? '#'}
                                    preserveScroll
                                    className={`rounded-full px-3 py-1.5 text-xs transition-colors ${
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
                </section>
            </div>

            <AdminModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                ariaLabel={editing ? 'Edit brand' : 'Add brand'}
                maxWidthClass="max-w-md"
                className="p-6"
            >
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-[var(--text)]">
                        {editing ? 'Edit Brand' : 'New Brand'}
                    </h2>
                    <button
                        type="button"
                        onClick={() => setModalOpen(false)}
                        aria-label="Close brand form"
                        className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                <form
                    onSubmit={handleSubmit}
                    className="min-h-0 space-y-4 overflow-y-auto px-1 pb-1"
                >
                    <CatalogueImageField
                        kind="brand"
                        src={editing?.logo}
                        fallbackSrc={editing?.catalogue_image?.path}
                        name={form.data.name}
                        file={form.data.image}
                        removed={form.data.remove_image}
                        error={form.errors.image}
                        onChange={(image, remove_image) => {
                            form.clearErrors('image');
                            form.setData((data) => ({
                                ...data,
                                image,
                                remove_image,
                            }));
                        }}
                    />
                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
                            Brand name
                        </label>
                        <input
                            type="text"
                            required
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                        />
                        {form.errors.name && (
                            <p className="mt-1 text-xs text-[var(--danger)]">
                                {form.errors.name}
                            </p>
                        )}
                    </div>
                    <ArabicField label="Brand name" value={form.data.name_ar} onChange={value => form.setData('name_ar', value)} maxLength={200} error={form.errors.name_ar} />
                    <label className="block space-y-1.5 text-[13px] font-medium text-admin-ink">
                        <span>Description</span>
                        <textarea rows={3} value={form.data.description} onChange={event => form.setData('description', event.target.value)} className="admin-glass-input w-full rounded-xl px-3 py-2 text-sm" />
                    </label>
                    <ArabicField label="Description" value={form.data.description_ar} onChange={value => form.setData('description_ar', value)} error={form.errors.description_ar} multiline />


                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
                                Slug (optional)
                            </label>
                            <input
                                type="text"
                                value={form.data.slug}
                                onChange={(e) =>
                                    form.setData('slug', e.target.value)
                                }
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
                                Sort order
                            </label>
                            <input
                                type="number"
                                min={0}
                                value={form.data.sort_order}
                                onChange={(e) =>
                                    form.setData(
                                        'sort_order',
                                        Number(e.target.value),
                                    )
                                }
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-6 pt-1 text-sm">
                        <label className="flex cursor-pointer items-center gap-2">
                            <input
                                type="checkbox"
                                checked={form.data.is_active}
                                onChange={(e) =>
                                    form.setData('is_active', e.target.checked)
                                }
                                className="size-4 accent-[var(--accent)]"
                            />
                            Active
                        </label>
                        <label className="flex cursor-pointer items-center gap-2">
                            <input
                                type="checkbox"
                                checked={form.data.is_featured}
                                onChange={(e) =>
                                    form.setData(
                                        'is_featured',
                                        e.target.checked,
                                    )
                                }
                                className="size-4 accent-[var(--accent)]"
                            />
                            Featured
                        </label>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            className="admin-glass-pill h-10 cursor-pointer rounded-xl px-4 text-sm"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="admin-btn-primary h-10 cursor-pointer rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
                        >
                            {editing ? 'Save changes' : 'Create brand'}
                        </button>
                    </div>
                </form>
            </AdminModal>
        </>
    );
}
