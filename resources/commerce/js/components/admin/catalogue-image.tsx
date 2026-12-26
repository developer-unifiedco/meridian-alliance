import { useState } from 'react';

export function catalogueImageUrl(path: string) {
    return /^(https?:\/\/|blob:)/i.test(path)
        ? path
        : `/${path.replace(/^\/+/, '')}`;
}

export function CatalogueImage({
    name,
    src,
    fallbackSrc,
    cover = false,
    className = 'size-12',
}: {
    name: string;
    src?: string | null;
    fallbackSrc?: string | null;
    cover?: boolean;
    className?: string;
}) {
    const [failed, setFailed] = useState<string[]>([]);
    const source = [src, fallbackSrc].find(
        (path) => path && !failed.includes(path),
    );
    const initials =
        name
            .trim()
            .split(/\s+/u)
            .slice(0, 2)
            .map((word) => Array.from(word)[0])
            .join('')
            .toLocaleUpperCase() || '—';

    return (
        <div
            aria-hidden="true"
            className={`${className} flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-admin-line ${source ? 'bg-white' : 'bg-admin-ink/10 text-admin-muted'}`}
        >
            {source ? (
                <img
                    src={catalogueImageUrl(source)}
                    alt=""
                    width={64}
                    height={64}
                    loading="lazy"
                    onError={() =>
                        setFailed((previous) => [...previous, source])
                    }
                    className={
                        cover
                            ? 'size-full object-cover'
                            : 'size-full object-contain p-1'
                    }
                />
            ) : (
                <span className="text-sm font-semibold">{initials}</span>
            )}
        </div>
    );
}
