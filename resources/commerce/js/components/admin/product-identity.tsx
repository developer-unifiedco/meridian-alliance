import { Link } from '@inertiajs/react';
import { Package } from 'lucide-react';
import { catalogueImageUrl } from './catalogue-image';

export function ProductIdentity({
    id,
    name,
    imagePath,
    description,
    compact = false,
    onClick,
}: {
    name: string;
    imagePath?: string | null;
    description: string;
    compact?: boolean;
} & ({ id: number; onClick?: never } | { id?: never; onClick: () => void })) {
    const className = 'flex min-w-0 items-center gap-3 rounded-lg text-left';
    const content = (
        <>
            <span
                className={`border-admin-line bg-admin-ink/12 size-10 shrink-0 overflow-hidden rounded-full border ${compact ? 'hidden sm:block' : ''}`}
            >
                {imagePath ? (
                    <img
                        src={catalogueImageUrl(imagePath)}
                        alt=""
                        width={40}
                        height={40}
                        className="size-full object-cover"
                        loading="lazy"
                    />
                ) : (
                    <span className="text-admin-subtle flex size-full items-center justify-center">
                        <Package aria-hidden="true" className="size-4" />
                    </span>
                )}
            </span>
            <span className="min-w-0">
                <span
                    className={`text-admin-ink block text-[15px] font-semibold ${compact ? 'wrap-anywhere sm:truncate' : 'truncate'}`}
                >
                    {name}
                </span>
                <span className="text-admin-muted block truncate text-[13px] font-medium">
                    {description}
                </span>
            </span>
        </>
    );

    return onClick ? (
        <button
            type="button"
            className={`${className} cursor-pointer`}
            onClick={onClick}
        >
            {content}
        </button>
    ) : (
        <Link href={`/admin/products/${id}`} className={className}>
            {content}
        </Link>
    );
}
