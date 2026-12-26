import { StorefrontLink } from '@/components/storefront/storefront-link';
import { ArrowUpRight, Heart } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import type { Edit, Fragrance } from './fragrances';

export function Photo({ src, alt = '' }: { src: string; alt?: string }) {
    return src ? (
        <img className="photo-fill" src={src} alt={alt} loading="lazy" decoding="async" />
    ) : null;
}

export function ProductCard({
    product,
    href,
    children,
    showFamily,
    save,
}: {
    product: Fragrance;
    href?: string;
    children: ReactNode;
    showFamily?: boolean;
    save?: { saved: boolean; toggle: () => void };
}) {
    const content = (
        <>
            <span className="bottle">
                <Photo src={product.image} />
                {href && (
                    <span className="quick" aria-hidden="true">
                        <ArrowUpRight />
                    </span>
                )}
            </span>
            <span className="product-info">
                <strong>{product.name}</strong>
                {showFamily && product.family && <span>{product.family}</span>}
            </span>
        </>
    );

    return (
        <article className="product">
            {href ? (
                <StorefrontLink className="product-card-link" href={href} aria-label={product.name}>
                    {content}
                </StorefrontLink>
            ) : (
                <div className="product-card-link">{content}</div>
            )}
            {save && (
                <button
                    type="button"
                    className="fragrance-save"
                    aria-label={`Save ${product.name}`}
                    aria-pressed={save.saved}
                    onClick={save.toggle}
                >
                    <Heart aria-hidden="true" />
                </button>
            )}
            {children}
        </article>
    );
}

export function FragranceEdit({
    edit,
    anchor,
    primary,
    showImage,
    children,
}: {
    edit: Pick<Edit, 'id' | 'name' | 'image'>;
    anchor: string;
    primary?: boolean;
    showImage?: boolean;
    children: ReactNode;
}) {
    const heading = useId();
    const Heading = primary ? 'h1' : 'h2';
    const editorial = ['for-him', 'for-her', 'oud', 'date-night', 'party'].includes(edit.id);
    return (
        <section className={`edit edit-${edit.id}`} id={anchor} aria-labelledby={heading}>
            <div className="edit-layout">
                <div className="edit-heading" data-reveal>
                    {(editorial || showImage) && <Photo src={edit.image} />}
                    <Heading id={heading}>{edit.name}</Heading>
                </div>
                <div className="edit-products" data-reveal>
                    {children}
                </div>
            </div>
        </section>
    );
}
