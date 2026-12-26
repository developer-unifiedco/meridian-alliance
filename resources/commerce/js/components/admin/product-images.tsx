import { Button } from '@ui-sdk/react/button';
import { ImagePlus, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { CatalogueImage, catalogueImageUrl } from './catalogue-image';

export type ImageMode = 'shared' | 'variant';
export type ProductImage = {
    id: number;
    path: string;
    product_variant_id: number | null;
};
export type ImageUpload = { key: string; file: File };
export type ImageUploadLimits = {
    fileBytes: number;
    postBytes: number;
    files: number;
};

type ImageVariant = {
    id?: number;
    name: string;
    sku: string;
    imageKey?: string;
    images?: ImageUpload[];
};

const modeOptions = [
    { value: 'shared', label: 'Shared by all variants' },
    { value: 'variant', label: 'Separate by variant' },
];

function variantLabel(variant: ImageVariant, index: number) {
    const name = variant.name.trim() || `Variant ${index + 1}`;
    return variant.sku.trim() ? `${name} · ${variant.sku.trim()}` : name;
}

export function productImageMode(
    mode: ImageMode | null,
    images: ProductImage[],
): ImageMode {
    return (
        mode ??
        (images.some((image) => image.product_variant_id !== null)
            ? 'variant'
            : 'shared')
    );
}

export function productCover(
    mode: ImageMode | null,
    images: ProductImage[],
    variants: { id?: number; is_active: boolean; is_default?: boolean }[],
) {
    const shared = images.find((image) => image.product_variant_id === null);
    if (mode === 'shared') return shared?.path;
    if (mode === 'variant') {
        const active = variants.filter((variant) => variant.is_active);
        const defaultVariant =
            active.find((variant) => variant.is_default) ?? active[0];

        return (
            images.find(
                (image) => image.product_variant_id === defaultVariant?.id,
            ) ??
            shared ??
            images[0]
        )?.path;
    }

    return images[0]?.path;
}

function SavedImage({ image, label }: { image: ProductImage; label: string }) {
    return (
        <a
            href={catalogueImageUrl(image.path)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            className="block rounded-xl"
        >
            <CatalogueImage
                name={label}
                src={image.path}
                className="size-[76px]"
            />
        </a>
    );
}

function ImagePreview({ upload }: { upload: ImageUpload }) {
    const [src, setSrc] = useState('');
    useEffect(() => {
        const url = URL.createObjectURL(upload.file);
        setSrc(url);
        return () => URL.revokeObjectURL(url);
    }, [upload]);

    return (
        <CatalogueImage
            name={upload.file.name}
            src={src}
            className="size-[76px]"
        />
    );
}

export function ProductImageList({
    mode,
    images,
    variants,
}: {
    mode: ImageMode | null;
    images: ProductImage[];
    variants: ImageVariant[];
}) {
    const shared = productImageMode(mode, images) === 'shared';
    const groups = [
        { id: null, name: 'Shared images' },
        ...variants.flatMap((variant, index) =>
            variant.id === undefined
                ? []
                : [{ id: variant.id, name: variantLabel(variant, index) }],
        ),
    ];

    return (
        <section
            aria-labelledby="product-images-heading"
            className="rounded-2xl border border-admin-line bg-admin-ink/[0.04] p-4"
        >
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2
                    id="product-images-heading"
                    className="text-sm font-semibold text-admin-ink"
                >
                    Product images
                </h2>
                <p className="text-xs text-admin-muted">
                    {shared ? 'Shared by all variants' : 'Separate by variant'}
                </p>
            </div>
            {images.length === 0 ? (
                <p className="text-sm text-admin-muted">
                    No images have been added.
                </p>
            ) : (
                <div className="grid gap-4">
                    {groups.map((group) => {
                        const matching = images.filter(
                            (image) => image.product_variant_id === group.id,
                        );
                        if (matching.length === 0) return null;
                        return (
                            <div key={group.id ?? 'shared'}>
                                <h3 className="mb-2 text-xs font-medium text-admin-muted">
                                    {group.name}
                                    {shared &&
                                        group.id !== null &&
                                        ' (saved for variant mode)'}
                                </h3>
                                <ul className="flex flex-wrap gap-2">
                                    {matching.map((image, index) => (
                                        <li key={image.id}>
                                            <SavedImage
                                                image={image}
                                                label={`Open image ${index + 1} from ${group.name}`}
                                            />
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}

export function ProductGalleryEditor({
    headingId,
    mode,
    images,
    variants,
    sharedUploads,
    uploadLimits,
    onModeChange,
    onUploadsChange,
    onRemove,
    error,
    disabled,
}: {
    headingId: string;
    mode: ImageMode;
    images: ProductImage[];
    variants: ImageVariant[];
    sharedUploads: ImageUpload[];
    uploadLimits: ImageUploadLimits;
    onModeChange: (mode: ImageMode) => void;
    onUploadsChange: (index: number | null, uploads: ImageUpload[]) => void;
    onRemove: (id: number) => void;
    error?: string;
    disabled: boolean;
}) {
    const [target, setTarget] = useState('shared');
    const [uploadError, setUploadError] = useState('');
    const inputId = useId();
    const variantOptions = variants.map((variant, index) => ({
        value:
            variant.id === undefined
                ? (variant.imageKey ?? String(index))
                : `saved-${variant.id}`,
        label: variantLabel(variant, index),
    }));
    const variantIndex =
        mode === 'variant'
            ? variantOptions.findIndex((option) => option.value === target)
            : -1;
    const activeVariant = variants[variantIndex];
    const matching =
        activeVariant && activeVariant.id === undefined
            ? []
            : images.filter(
                  (image) =>
                      image.product_variant_id === (activeVariant?.id ?? null),
              );
    const uploads = activeVariant
        ? (activeVariant.images ?? [])
        : sharedUploads;
    const caption = activeVariant
        ? variantOptions[variantIndex].label
        : 'Shared images';

    function addFiles(files: File[]) {
        if (!files.length) return;
        const pending = [
            ...sharedUploads,
            ...variants.flatMap((variant) => variant.images ?? []),
        ];
        if (files.some((file) => file.size > uploadLimits.fileBytes)) {
            setUploadError(
                `Each image must be ${(uploadLimits.fileBytes / 1048576).toFixed(1).replace(/\.0$/, '')} MB or smaller.`,
            );
            return;
        }
        const queuedBytes = pending.reduce(
            (total, item) => total + item.file.size,
            0,
        );
        const addedBytes = files.reduce((total, file) => total + file.size, 0);
        if (
            pending.length + files.length > uploadLimits.files ||
            (uploadLimits.postBytes > 0 &&
                queuedBytes + addedBytes >= uploadLimits.postBytes - 131072)
        ) {
            setUploadError(
                'This batch is too large. Save the current images, then add the rest.',
            );
            return;
        }
        setUploadError('');
        onUploadsChange(activeVariant ? variantIndex : null, [
            ...uploads,
            ...files.map((file) => ({ key: crypto.randomUUID(), file })),
        ]);
    }

    return (
        <section aria-labelledby={headingId}>
            <div className="admin-modal-section grid gap-3 p-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1">
                        <label
                            htmlFor="product-image-mode"
                            className="text-[13px] font-medium text-admin-muted"
                        >
                            Image mode
                        </label>
                        <ChoiceDropdown
                            id="product-image-mode"
                            label="Image mode"
                            className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                            value={mode}
                            options={modeOptions}
                            searchable={false}
                            disabled={disabled}
                            onChange={(value) => {
                                onModeChange(value as ImageMode);
                                setTarget(
                                    value === 'variant'
                                        ? (variantOptions[0]?.value ?? 'shared')
                                        : 'shared',
                                );
                                setUploadError('');
                            }}
                        />
                    </div>
                    {mode === 'variant' && (
                        <div className="grid gap-1">
                            <label
                                htmlFor="product-image-variant"
                                className="text-[13px] font-medium text-admin-muted"
                            >
                                Gallery to edit
                            </label>
                            <ChoiceDropdown
                                id="product-image-variant"
                                label="Gallery to edit"
                                className="admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm"
                                value={activeVariant ? target : 'shared'}
                                options={[
                                    { value: 'shared', label: 'Shared images' },
                                    ...variantOptions,
                                ]}
                                disabled={disabled}
                                onChange={(value) => {
                                    setTarget(value);
                                    setUploadError('');
                                }}
                            />
                        </div>
                    )}
                </div>
                {mode === 'variant' && (
                    <p className="text-xs text-admin-muted">
                        Variants without their own photos use the shared images.
                    </p>
                )}
                {matching.length + uploads.length > 0 ? (
                    <ul aria-label={caption} className="flex flex-wrap gap-3">
                        {matching.map((image, index) => (
                            <li
                                key={image.id}
                                className="grid justify-items-center gap-1"
                            >
                                <SavedImage
                                    image={image}
                                    label={`Open image ${index + 1} from ${caption}`}
                                />
                                <Button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => onRemove(image.id)}
                                    aria-label={`Remove image ${index + 1} from ${caption}`}
                                    className="inline-flex min-h-10 items-center gap-1 rounded-md px-1.5 text-xs text-admin-muted hover:text-admin-danger"
                                >
                                    <X
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />{' '}
                                    Remove
                                </Button>
                            </li>
                        ))}
                        {uploads.map((upload) => (
                            <li
                                key={upload.key}
                                className="grid justify-items-center gap-1"
                            >
                                <ImagePreview upload={upload} />
                                <Button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => {
                                        onUploadsChange(
                                            activeVariant ? variantIndex : null,
                                            uploads.filter(
                                                (item) =>
                                                    item.key !== upload.key,
                                            ),
                                        );
                                        setUploadError('');
                                    }}
                                    aria-label={`Remove ${upload.file.name}`}
                                    className="inline-flex min-h-10 items-center gap-1 rounded-md px-1.5 text-xs text-admin-muted hover:text-admin-danger"
                                >
                                    <X
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />{' '}
                                    Remove
                                </Button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-admin-muted">
                        No images in this gallery.
                    </p>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <label
                        htmlFor={inputId}
                        className={`admin-glass-pill relative inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-[13px] font-medium text-admin-ink focus-within:outline focus-within:outline-1 focus-within:[outline-color:var(--focus-outline-color)] ${disabled ? 'cursor-default opacity-60' : 'cursor-pointer hover:bg-admin-ink/10'}`}
                    >
                        <ImagePlus aria-hidden="true" className="size-4" /> Add
                        images
                        <input
                            id={inputId}
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={disabled}
                            className="sr-only"
                            onChange={(event) => {
                                addFiles(
                                    Array.from(event.currentTarget.files ?? []),
                                );
                                event.currentTarget.value = '';
                            }}
                        />
                    </label>
                    <p aria-live="polite" className="text-xs text-admin-muted">
                        {uploads.length > 0 &&
                            `${uploads.length} ${uploads.length === 1 ? 'image' : 'images'} ready to save`}
                    </p>
                </div>
                {(uploadError || error) && (
                    <p role="alert" className="text-sm text-admin-danger">
                        {uploadError || error}
                    </p>
                )}
            </div>
        </section>
    );
}
