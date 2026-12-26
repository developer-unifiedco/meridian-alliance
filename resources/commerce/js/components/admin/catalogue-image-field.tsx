import { Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CatalogueImage } from './catalogue-image';

type Props = {
    kind: 'brand' | 'category' | 'collection';
    src?: string | null;
    fallbackSrc?: string | null;
    name: string;
    file: File | null;
    removed: boolean;
    error?: string;
    disabled?: boolean;
    onChange: (file: File | null, removed: boolean) => void;
};

const labels = {
    brand: 'Brand image',
    category: 'Category image',
    collection: 'Collection image',
};

export function CatalogueImageField({
    kind,
    src,
    fallbackSrc,
    name,
    file,
    removed,
    error,
    disabled,
    onChange,
}: Props) {
    const id = `${kind}-image`;
    const input = useRef<HTMLInputElement>(null);
    const [preview, setPreview] = useState<string | null>(null);
    useEffect(() => {
        const url = file ? URL.createObjectURL(file) : null;
        setPreview(url);
        return () => {
            if (url) URL.revokeObjectURL(url);
        };
    }, [file]);
    const hasUpload = !!file || (!!src && !removed);

    return (
        <div>
            <label
                htmlFor={id}
                className="mb-1.5 block text-xs font-medium text-admin-muted"
            >
                {labels[kind]}
            </label>
            <div className="flex items-center gap-3">
                <CatalogueImage
                    name={name}
                    src={preview ?? (removed ? null : src)}
                    fallbackSrc={fallbackSrc}
                    cover={kind !== 'brand'}
                    className="size-16"
                />
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <label className="admin-glass-pill relative inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold focus-field">
                            <Upload aria-hidden="true" className="size-3.5" />
                            {hasUpload ? 'Replace image' : 'Upload image'}
                            <input
                                id={id}
                                name="image"
                                ref={input}
                                type="file"
                                disabled={disabled}
                                accept="image/jpeg,image/png,image/webp"
                                aria-describedby={
                                    error
                                        ? `${id}-error ${id}-hint`
                                        : `${id}-hint`
                                }
                                aria-invalid={!!error}
                                className="absolute inset-0 size-full cursor-pointer opacity-0"
                                onChange={(event) => {
                                    const selected = event.target.files?.[0];
                                    if (selected) onChange(selected, false);
                                }}
                            />
                        </label>
                        {hasUpload && (
                            <button
                                type="button"
                                disabled={disabled}
                                className="min-h-9 rounded px-1 text-xs font-medium text-admin-muted hover:text-admin-ink"
                                onClick={() => {
                                    if (input.current) input.current.value = '';
                                    onChange(null, true);
                                }}
                            >
                                Remove image
                            </button>
                        )}
                    </div>
                    <p
                        id={`${id}-hint`}
                        className="mt-1 text-xs text-admin-subtle"
                    >
                        JPG, PNG or WebP, up to 2 MB.
                        {!hasUpload &&
                            fallbackSrc &&
                            (kind === 'collection'
                                ? ' A collection item image is used by default.'
                                : ' A product photo is used by default.')}
                    </p>
                </div>
            </div>
            {error && (
                <p
                    id={`${id}-error`}
                    role="alert"
                    className="mt-1.5 text-xs text-admin-danger"
                >
                    {error}
                </p>
            )}
        </div>
    );
}
