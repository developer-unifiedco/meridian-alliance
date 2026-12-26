import { Link } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import type { CatalogueCard } from '@/data/homepage';

export function BrandTile({ brand }: { brand: CatalogueCard }) {
    const [failedImage, setFailedImage] = useState('');
    return (
        <Link href={brand.href} className="collection-brand">
            <span className="collection-brand-art" aria-hidden="true">
                {brand.image && brand.image !== failedImage ? (
                    <img
                        src={brand.image}
                        alt=""
                        width={240}
                        height={120}
                        loading="lazy"
                        onError={() => setFailedImage(brand.image)}
                    />
                ) : (
                    <span>{brand.label.slice(0, 1)}</span>
                )}
            </span>
            <span className="collection-brand-label">
                {brand.label}
                <ArrowRight aria-hidden="true" />
            </span>
        </Link>
    );
}
