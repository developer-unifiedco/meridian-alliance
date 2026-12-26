import { ArabicField } from '@/components/admin/arabic-field';
import { CatalogueImage } from '@/components/admin/catalogue-image';
import { CatalogueImageField } from '@/components/admin/catalogue-image-field';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { Head, router, useForm } from '@inertiajs/react';
import { Edit2, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AdminModal } from '@/components/admin/admin-modal';

type CategoryRow = {
    id: number;
    image: string | null;
    catalogue_image_path: string | null;
    parent_id: number | null;
    name: string;
    name_ar?: string | null;
    description?: string | null;
    description_ar?: string | null;
    slug: string;
    is_active: boolean;
    sort_order: number;
    products_count: number;
    children_count: number;
    parent?: { id: number; name: string } | null;
};

type Props = {
    categories: CategoryRow[];
};

export default function AdminCategories({ categories }: Props) {
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<CategoryRow | null>(null);

    const form = useForm(() => ({
        image: null as File | null,
        remove_image: false,
        parent_id: '' as string | number,
        name: '',
        name_ar: '',
        description: '',
        description_ar: '',
        slug: '',
        is_active: true,
        sort_order: 0,
    }));

    const openCreate = () => {
        setEditing(null);
        form.reset();
        form.clearErrors();
        setModalOpen(true);
    };

    const openEdit = (category: CategoryRow) => {
        setEditing(category);
        form.setData({
            image: null,
            remove_image: false,
            parent_id: category.parent_id ?? '',
            name: category.name,
            name_ar: category.name_ar ?? '',
            description: category.description ?? '',
            description_ar: category.description_ar ?? '',
            slug: category.slug,
            is_active: category.is_active,
            sort_order: category.sort_order,
        });
        form.clearErrors();
        setModalOpen(true);
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            ...data,
            parent_id: data.parent_id === '' ? null : Number(data.parent_id),
            ...(editing ? { _method: 'PUT' } : {}),
        }));
        form.post(
            editing ? `/admin/categories/${editing.id}` : '/admin/categories',
            {
                forceFormData: true,
                onSuccess: () => {
                    toast.success(
                        editing ? 'Category updated' : 'Category created',
                    );
                    setModalOpen(false);
                    form.reset();
                },
            },
        );
    };

    const handleDelete = (category: CategoryRow) => {
        router.delete(`/admin/categories/${category.id}`, {
            onSuccess: () => toast.success('Category deleted'),
            onError: (errs) =>
                toast.error(errs.category ?? 'Could not delete category'),
        });
    };

    return (
        <>
            <Head title="Categories" />

            <div className="flex min-h-full flex-col gap-4">
                <section className="admin-glass-card flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                        <h1 className="text-[18px] font-medium text-admin-ink">
                            Categories
                        </h1>
                        <p className="mt-0.5 text-[13px] text-admin-muted">
                            {categories.length} categories &amp; subcategories
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={openCreate}
                        className="admin-btn-primary flex h-10 cursor-pointer items-center gap-2 rounded-full bg-admin-accent px-4 text-sm font-medium text-admin-on-accent shadow-sm transition-transform active:scale-[0.97]"
                    >
                        <Plus className="size-4" />
                        Add category
                    </button>
                </section>

                <section className="admin-glass-card flex-1 overflow-x-auto p-4">
                    <table className="w-full min-w-[680px] text-left text-sm">
                        <thead>
                            <tr className="border-b border-admin-line text-xs text-admin-subtle">
                                <th className="pb-3 font-medium">Category</th>
                                <th className="pb-3 font-medium">Parent</th>
                                <th className="pb-3 font-medium">Slug</th>
                                <th className="pb-3 font-medium">Products</th>
                                <th className="pb-3 font-medium">Status</th>
                                <th className="pb-3 text-right font-medium">
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-admin-line">
                            {categories.map((cat) => (
                                <tr
                                    key={cat.id}
                                    className="transition-colors hover:bg-admin-ink/[0.04]"
                                >
                                    <td className="py-3 font-medium text-admin-ink">
                                        <span className="inline-flex items-center gap-2">
                                            <CatalogueImage
                                                name={cat.name}
                                                src={cat.image}
                                                fallbackSrc={
                                                    cat.catalogue_image_path
                                                }
                                                cover
                                                className="size-10"
                                            />
                                            {cat.name}
                                        </span>
                                    </td>
                                    <td className="py-3 text-admin-muted">
                                        {cat.parent?.name ?? 'Top-level'}
                                    </td>
                                    <td className="py-3 text-xs text-admin-subtle">
                                        /{cat.slug}
                                    </td>
                                    <td className="py-3 text-admin-muted">
                                        {cat.products_count}
                                    </td>
                                    <td className="py-3">
                                        <span
                                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                                cat.is_active
                                                    ? 'bg-admin-positive/20 text-admin-positive'
                                                    : 'bg-admin-ink/10 text-admin-subtle'
                                            }`}
                                        >
                                            {cat.is_active
                                                ? 'Active'
                                                : 'Hidden'}
                                        </span>
                                    </td>
                                    <td className="py-3">
                                        <div className="flex justify-end gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => openEdit(cat)}
                                                aria-label={`Edit ${cat.name}`}
                                                className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full text-admin-muted"
                                            >
                                                <Edit2 className="size-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleDelete(cat)
                                                }
                                                aria-label={`Delete ${cat.name}`}
                                                className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full text-admin-danger"
                                            >
                                                <Trash2 className="size-3.5" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            </div>

            <AdminModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                ariaLabel={editing ? 'Edit category' : 'New category'}
                maxWidthClass="max-w-md"
                className="p-6"
            >
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-[var(--text)]">
                        {editing ? 'Edit Category' : 'New Category'}
                    </h2>
                    <button
                        type="button"
                        onClick={() => setModalOpen(false)}
                        aria-label="Close category form"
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
                        kind="category"
                        src={editing?.image}
                        fallbackSrc={editing?.catalogue_image_path}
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
                        <label
                            htmlFor="choice-parent-category"
                            className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
                        >
                            Parent category
                        </label>
                        <ChoiceDropdown
                            value={form.data.parent_id}
                            onChange={(value) =>
                                form.setData('parent_id', value)
                            }
                            className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                            label="Parent category"
                            id="choice-parent-category"
                            options={[
                                {
                                    value: '',
                                    label: 'None (Top-level category)',
                                },
                            ]}
                            source={
                                editing
                                    ? `/admin/options/parent-categories?exclude=${editing.id}`
                                    : '/admin/options/parent-categories'
                            }
                            selectedLabel={editing?.parent?.name}
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="category-name"
                            className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
                        >
                            Category name
                        </label>
                        <input
                            id="category-name"
                            name="name"
                            type="text"
                            required
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                        />
                    </div>
                    <ArabicField label="Category name" value={form.data.name_ar} onChange={value => form.setData('name_ar', value)} maxLength={200} error={form.errors.name_ar} />
                    <label className="block space-y-1.5 text-[13px] font-medium text-admin-ink">
                        <span>Description</span>
                        <textarea rows={3} value={form.data.description} onChange={event => form.setData('description', event.target.value)} className="admin-glass-input w-full rounded-xl px-3 py-2 text-sm" />
                    </label>
                    <ArabicField label="Description" value={form.data.description_ar} onChange={value => form.setData('description_ar', value)} error={form.errors.description_ar} multiline />


                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label
                                htmlFor="category-slug"
                                className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
                            >
                                Slug (optional)
                            </label>
                            <input
                                id="category-slug"
                                name="slug"
                                type="text"
                                value={form.data.slug}
                                onChange={(e) =>
                                    form.setData('slug', e.target.value)
                                }
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                            />
                        </div>
                        <div>
                            <label
                                htmlFor="category-sort_order"
                                className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
                            >
                                Sort order
                            </label>
                            <input
                                id="category-sort_order"
                                name="sort_order"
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

                    <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm">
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
                            className="admin-btn-primary h-10 cursor-pointer rounded-xl px-5 text-sm font-semibold"
                        >
                            {form.processing
                                ? 'Saving…'
                                : editing
                                  ? 'Save changes'
                                  : 'Create category'}
                        </button>
                    </div>
                </form>
            </AdminModal>
        </>
    );
}
