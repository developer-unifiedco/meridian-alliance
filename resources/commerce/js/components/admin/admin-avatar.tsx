import { useState } from 'react';

export function AdminAvatar({ src, initials, className }: {
    src?: string | null;
    initials: string;
    className: string;
}) {
    const [failedSource, setFailedSource] = useState<string>();

    return (
        <span aria-hidden="true" className={className}>
            {src && src !== failedSource ? (
                <img
                    alt=""
                    src={src}
                    width={80}
                    height={80}
                    className="size-full rounded-full object-cover"
                    onError={() => setFailedSource(src)}
                />
            ) : initials}
        </span>
    );
}
