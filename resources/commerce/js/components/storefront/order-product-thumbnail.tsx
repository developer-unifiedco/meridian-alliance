import { useState } from 'react';

export function OrderProductThumbnail({
    image,
    name,
    className,
}: {
    image: string;
    name: string;
    className?: string;
}) {
    const [failedImage, setFailedImage] = useState<string>();

    return (
        <span
            aria-hidden="true"
            className={`grid shrink-0 place-items-center overflow-hidden rounded-md bg-nm-cream text-sm font-semibold text-nm-rose-dark ${className ?? ''}`}
        >
            {image && image !== failedImage ? (
                <img
                    src={image}
                    alt=""
                    width={64}
                    height={64}
                    loading="lazy"
                    className="size-full object-contain"
                    onError={() => setFailedImage(image)}
                />
            ) : (
                name.trim().slice(0, 1)
            )}
        </span>
    );
}
