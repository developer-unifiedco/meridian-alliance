import { ImageOff } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { WishlistButton } from './wishlist-button';
import { OfferSaving } from './offer-price';
import { RetailCardPurchase, useRetailCardSelection } from './retail-card-purchase';
import { productVariantHref, type ShoppingProduct } from '../../data/catalogue';
import type { WishlistKey } from '../../storefront/wishlist-storage';
import '../../../css/retail-product-card.css';

const parkurCutouts = new Map([
    ['MA-A521', '/meridian-assets/assets/motion/A521.webp'],
    ['MA-A517', '/meridian-assets/assets/motion/A517.webp'],
    ['MA-A522', '/meridian-assets/assets/motion/A522.webp'],
    ['MA-PARKUR-SUNFLOWER', '/meridian-assets/assets/motion/4640075008974.webp'],
]);

export type ProductCardLinkProps = {
    href: string;
    className: string;
    children: ReactNode;
};

export function RetailProductCard({
    product,
    name,
    brand,
    image,
    sku,
    href,
    wishKeys,
    preferredVariantId,
    loading,
    as: Card = 'article',
    id,
    link: ProductLink = 'a',
}: {
    product?: ShoppingProduct;
    name: string;
    brand: string;
    image: string;
    sku?: string;
    href: string;
    wishKeys: WishlistKey[];
    preferredVariantId?: number;
    loading?: boolean;
    as?: 'article' | 'li';
    id?: string;
    link?: 'a' | ComponentType<ProductCardLinkProps>;
}) {
    const selection = useRetailCardSelection(product, preferredVariantId);
    const destination = product ? productVariantHref(product.href, selection.variant?.id) : href;
    const parkurSku = [selection.variant?.sku, sku, ...(product?.skus ?? [])]
        .find((value) => value && parkurCutouts.has(value));
    const photo = parkurCutouts.get(parkurSku ?? '') ?? image;

    return (
        <Card id={id} className="retail-product-card">
            <div className="retail-product-media">
                <div className="retail-product-tools">
                    <span className="retail-product-saving" aria-live="polite" aria-atomic="true">
                        {selection.variant && <OfferSaving variant={selection.variant} compactOnMobile />}
                    </span>
                    <WishlistButton name={name} keys={wishKeys} className="retail-product-heart" />
                </div>
                <div className="retail-product-photo">
                    {photo ? (
                        <img src={photo} alt="" width={720} height={540} loading="lazy" decoding="async" />
                    ) : <ImageOff aria-hidden="true" size={24} />}
                </div>
            </div>
            <div className="retail-product-card-body">
                <div className="retail-product-identity">
                    <p className="retail-product-card-brand" translate="no">{brand}</p>
                    <h3 className="retail-product-card-name">
                        <ProductLink href={destination} className="retail-product-link">
                            <span>{name}</span>
                        </ProductLink>
                    </h3>
                </div>
                <RetailCardPurchase product={product} name={name} href={href} selection={selection} loading={loading} />
            </div>
        </Card>
    );
}
