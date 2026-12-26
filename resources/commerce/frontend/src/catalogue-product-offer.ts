import { useStorefront } from '../../js/hooks/storefront-state';
import { productWishKeys, skuWishKey } from '../../js/storefront/wishlist-storage';
import type { Product } from './catalogue';

export function useCatalogueProductOffer(product: Product) {
    const { productsById, shoppingProducts, catalogue, catalogueError } = useStorefront();
    const offer = product.productId
        ? productsById.get(`catalogue:${product.productId}`)
        : shoppingProducts.find(({ skus }) => skus?.includes(product.sku));
    const wishKey = skuWishKey(product.sku);

    return {
        offer,
        preferredVariantId: offer?.variants.find(({ sku }) => sku === product.sku)?.id,
        loading: !catalogue && !catalogueError,
        wishKeys: offer ? [wishKey, ...productWishKeys(offer)] : [wishKey],
    };
}
