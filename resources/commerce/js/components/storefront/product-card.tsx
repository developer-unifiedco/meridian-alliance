import { StorefrontLink } from './storefront-link';
import { WishlistButton } from './wishlist-button';
import { RetailCardPurchase } from './retail-card-purchase';
import { RetailProductCard } from './retail-product-card';
import { productAssetUrl, type ShoppingProduct } from '../../data/catalogue';
import { productWishKeys } from '../../storefront/wishlist-storage';

export function ProductPurchase({ product }: { product: ShoppingProduct }) {
    return (
        <div className="product-purchase">
            <RetailCardPurchase product={product} name={product.name} href={product.href} />
            <WishlistButton name={product.name} keys={productWishKeys(product)} />
        </div>
    );
}

export function ProductCard({
    product,
    image,
    title = product.name,
    subtitle = product.brand,
    as,
}: {
    product: ShoppingProduct;
    image?: string;
    title?: string;
    subtitle?: string;
    as?: 'article' | 'li';
}) {
    return (
        <RetailProductCard
            product={product}
            name={title}
            brand={subtitle}
            image={image || productAssetUrl(product.image)}
            href={product.href}
            wishKeys={productWishKeys(product)}
            as={as}
            link={StorefrontLink}
        />
    );
}
