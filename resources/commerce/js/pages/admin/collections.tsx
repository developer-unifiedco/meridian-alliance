import { ArabicField } from '@/components/admin/arabic-field';
import {
    AdminTab,
    AdminTabsList,
    AdminTabsPanel,
} from '@/components/admin/admin-tabs';
import { Tabs } from '@ui-sdk/react/tabs';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { Head, router } from '@inertiajs/react';
import { Edit2, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AdminModal } from '@/components/admin/admin-modal';
import { CatalogueImage } from '@/components/admin/catalogue-image';
import { CatalogueImageField } from '@/components/admin/catalogue-image-field';

const collectionTypes = ['product', 'brand'] as const;
type CollectionType = (typeof collectionTypes)[number];
const tabLabels = {
    product: 'Product collections',
    brand: 'Brand collections',
};

type CollectionRow = {
    type: CollectionType;
    id: number;
    name: string;
    name_ar?: string | null;
    description_ar?: string | null;
    slug: string;
    description: string | null;
    image: string | null;
    catalogue_image_path: string | null;
    is_active: boolean;
    sort_order: number;
    brands: { id: number; name: string }[];
    products: { id: number; name: string }[];
};

type ImageForm = { file: File | null; removed: boolean; error?: string };
const emptyImage: ImageForm = { file: null, removed: false };

type Props = {
    collections: CollectionRow[];
    brandCollectionsAvailable: boolean;
};

export default function AdminCollections({
    collections,
    brandCollectionsAvailable,
}: Props) {
    const groups = {
        product: collections.filter(
            (collection) => collection.type === 'product',
        ),
        brand: collections.filter((collection) => collection.type === 'brand'),
    };
    const preferredType =
        groups.product.length || !groups.brand.length ? 'product' : 'brand';
    const [chosenTab, setChosenTab] = useState<CollectionType | null>(null);
    const activeType = chosenTab ?? preferredType;
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<CollectionRow | null>(null);
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [description, setDescription] = useState('');
    const [nameAr, setNameAr] = useState('');
    const [descriptionAr, setDescriptionAr] = useState('');
    const [isActive, setIsActive] = useState(true);
    const [sortOrder, setSortOrder] = useState(0);
    const [saving, setSaving] = useState(false);
    const [formType, setFormType] = useState<CollectionType>('product');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [image, setImage] = useState<ImageForm>(emptyImage);

    const openCreate = () => {
        setFormType(activeType);
        setEditing(null);
        setName('');
        setSlug('');
        setDescription('');
        setNameAr('');
        setDescriptionAr('');
        setIsActive(true);
        setSortOrder(0);
        setSelectedIds([]);
        setImage(emptyImage);
        setModalOpen(true);
    };

    const openEdit = (col: CollectionRow) => {
        setFormType(col.type);
        setEditing(col);
        setName(col.name);
        setSlug(col.slug);
        setDescription(col.description ?? '');
        setNameAr(col.name_ar ?? '');
        setDescriptionAr(col.description_ar ?? '');
        setIsActive(col.is_active);
        setSortOrder(col.sort_order);
        const members = col.type === 'brand' ? col.brands : col.products;
        setSelectedIds(members.map((member) => String(member.id)));
        setImage(emptyImage);
        setModalOpen(true);
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (saving) return;
        const type = formType;
        const payload = {
            type,
            name,
            slug,
            description,
            name_ar: nameAr,
            description_ar: descriptionAr,
            is_active: isActive,
            sort_order: sortOrder,
            image: image.file,
            remove_image: image.removed,
            ...(editing ? { _method: 'PUT' } : {}),
            [type === 'brand' ? 'brand_ids' : 'product_ids']:
                selectedIds.map(Number),
        };

        setSaving(true);
        router.post(
            editing ? `/admin/collections/${editing.id}` : '/admin/collections',
            payload,
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setChosenTab(type);
                    toast.success(
                        editing ? 'Collection updated' : 'Collection created',
                    );
                    setModalOpen(false);
                },
                onError: (errors) => {
                    if (errors.image) {
                        setImage((current) => ({
                            ...current,
                            error: errors.image,
                        }));
                        return;
                    }
                    toast.error(
                        Object.values(errors)[0] ?? 'Could not save collection',
                    );
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    const handleDelete = (collection: CollectionRow) => {
        router.delete(`/admin/collections/${collection.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (groups[collection.type].length === 1) setChosenTab(null);
                toast.success('Collection deleted');
            },
        });
    };

    const memberLabel = formType === 'brand' ? 'Brands' : 'Products';

    return (
        <>
            <Head title="Collections" />

            <div className="flex min-h-full flex-col gap-4">
                <section className="admin-glass-card flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                        <h1 className="text-[18px] font-medium text-admin-ink">
                            Collections
                        </h1>
                        <p className="mt-0.5 text-[13px] text-admin-muted">
                            {collections.length} curated storefront collections
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={openCreate}
                        disabled={
                            activeType === 'brand' && !brandCollectionsAvailable
                        }
                        className="admin-btn-primary flex h-10 cursor-pointer items-center gap-2 rounded-full bg-admin-accent px-4 text-sm font-medium text-admin-on-accent shadow-sm transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Plus className="size-4" />
                        Add {activeType} collection
                    </button>
                </section>

                <Tabs
                    value={activeType}
                    onValueChange={(type) => {
                        if (type) setChosenTab(type);
                    }}
                    className="admin-glass-card min-w-0 flex-1 p-4"
                >
                    <AdminTabsList
                        aria-label="Collection type"
                        className="mb-4"
                    >
                        {collectionTypes.map((type) => (
                            <AdminTab key={type} value={type}>
                                {tabLabels[type]}
                            </AdminTab>
                        ))}
                    </AdminTabsList>
                    {collectionTypes.map((type) => (
                        <AdminTabsPanel key={type} value={type}>
                            {groups[type].length === 0 && (
                                <p className="px-1 py-6 text-sm text-admin-muted">
                                    {type === 'brand' &&
                                    !brandCollectionsAvailable
                                        ? 'Brand collections will be available after the database migration.'
                                        : `No ${type} collections yet.`}
                                </p>
                            )}
                            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                                {groups[type].map((col) => {
                                    const count = (
                                        type === 'brand'
                                            ? col.brands
                                            : col.products
                                    ).length;
                                    return (
                                        <div
                                            key={col.id}
                                            className="admin-glass-subcard flex flex-col justify-between p-4"
                                        >
                                            <div>
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <CatalogueImage
                                                            name={col.name}
                                                            src={col.image}
                                                            fallbackSrc={
                                                                col.catalogue_image_path
                                                            }
                                                            cover
                                                            className="size-10"
                                                        />
                                                        <h2 className="min-w-0 text-base font-medium wrap-anywhere text-admin-ink">
                                                            {col.name}
                                                        </h2>
                                                    </div>
                                                    <span
                                                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                                            col.is_active
                                                                ? 'bg-admin-positive/20 text-admin-positive'
                                                                : 'bg-admin-ink/10 text-admin-subtle'
                                                        }`}
                                                    >
                                                        {col.is_active
                                                            ? 'Active'
                                                            : 'Hidden'}
                                                    </span>
                                                </div>
                                                <p className="mt-1.5 line-clamp-2 text-xs text-admin-muted">
                                                    {col.description ||
                                                        `/${col.slug}`}
                                                </p>
                                            </div>

                                            <div className="mt-4 flex items-center justify-between border-t border-admin-line pt-3">
                                                <span className="text-xs font-medium text-[var(--text-muted)]">
                                                    {count} {type}
                                                    {count === 1 ? '' : 's'}
                                                </span>

                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            openEdit(col)
                                                        }
                                                        aria-label={`Edit ${col.name}`}
                                                        className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full text-admin-muted"
                                                    >
                                                        <Edit2 className="size-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleDelete(col)
                                                        }
                                                        aria-label={`Delete ${col.name}`}
                                                        className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full text-admin-danger"
                                                    >
                                                        <Trash2 className="size-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </AdminTabsPanel>
                    ))}
                </Tabs>
            </div>

            <AdminModal
                open={modalOpen}
                onClose={() => {
                    if (!saving) setModalOpen(false);
                }}
                ariaLabel={`${editing ? 'Edit' : 'New'} ${formType} collection`}
                maxWidthClass="max-w-xl"
                className="p-6"
            >
                <div className="mb-4 flex shrink-0 items-center justify-between">
                    <h2 className="text-lg font-semibold text-[var(--text)]">
                        {editing ? 'Edit' : 'New'} {formType} collection
                    </h2>
                    <button
                        type="button"
                        onClick={() => setModalOpen(false)}
                        disabled={saving}
                        aria-label="Close modal"
                        className="admin-glass-pill flex size-8 cursor-pointer items-center justify-center rounded-full"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                <form
                    onSubmit={handleSubmit}
                    className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1"
                >
                    <CatalogueImageField
                        kind="collection"
                        name={name}
                        src={editing?.image}
                        fallbackSrc={editing?.catalogue_image_path}
                        file={image.file}
                        removed={image.removed}
                        error={image.error}
                        disabled={saving}
                        onChange={(file, removed) =>
                            setImage({ file, removed })
                        }
                    />
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label
                                htmlFor="collection-name"
                                className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
                            >
                                Collection name
                            </label>
                            <input
                                type="text"
                                id="collection-name"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                            />
                        </div>
                        <div>
                            <label
                                htmlFor="collection-sort"
                                className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
                            >
                                Sort order
                            </label>
                            <input
                                type="number"
                                min={0}
                                id="collection-sort"
                                value={sortOrder}
                                onChange={(e) =>
                                    setSortOrder(Number(e.target.value))
                                }
                                className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                            />
                        </div>
                    </div>

                    <div>
                        <label
                            htmlFor="collection-description"
                            className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
                        >
                            Description
                        </label>
                        <input
                            type="text"
                            id="collection-description"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                        />
                    </div>
                    <ArabicField label="Collection name" value={nameAr} onChange={setNameAr} maxLength={200} />
                    <ArabicField label="Description" value={descriptionAr} onChange={setDescriptionAr} multiline />


                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={isActive}
                            onChange={(e) => setIsActive(e.target.checked)}
                            className="size-4 accent-[var(--accent)]"
                        />
                        Active
                    </label>

                    <div>
                        <label
                            htmlFor="collection-members"
                            className="mb-1.5 block text-xs font-medium text-admin-muted"
                        >
                            {memberLabel}
                        </label>
                        <ChoiceDropdown
                            id="collection-members"
                            label={memberLabel}
                            multiple
                            value={selectedIds}
                            onChange={setSelectedIds}
                            source={
                                formType === 'brand'
                                    ? '/admin/options/brands'
                                    : '/admin/options/products'
                            }
                            className="admin-glass-input h-10 w-full rounded-xl px-3 text-sm"
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            disabled={saving}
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
                                : editing
                                  ? 'Save changes'
                                  : 'Create collection'}
                        </button>
                    </div>
                </form>
            </AdminModal>
        </>
    );
}
