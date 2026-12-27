import { StorefrontLink } from '@/components/storefront/storefront-link';
import { ChevronRight, ImageOff } from 'lucide-react';
import { useState } from 'react';
import { formatMoney } from '@/lib/money';
import type { ChatbotProductCard as Product } from '@/types/chatbot';
import { WishlistButton } from './wishlist-button';
import { useStorefront } from '@/hooks/storefront-state';
import { productWishKeys } from '@/storefront/wishlist-storage';

function ProductImage({ src }: { src: string }) {
    const [failed, setFailed] = useState(false);

    return (
        <div className="store-chat-product-image">
            {src && !failed ? (
                <img
                    src={src}
                    alt=""
                    width={60}
                    height={60}
                    loading="lazy"
                    onError={() => setFailed(true)}
                />
            ) : (
                <ImageOff aria-hidden="true" />
            )}
        </div>
    );
}

export function ChatbotProductCard({
    product,
    standalone,
}: {
    product: Product;
    standalone: boolean;
}) {
    const { shoppingProducts } = useStorefront();
    const ProductLink = standalone ? 'a' : StorefrontLink;
    const id = `catalogue:${product.product_id}` as const;
    const wishKeys = productWishKeys(shoppingProducts.find((item) => item.id === id) ?? { id });
    const options = product.available_options?.filter((name) => name !== product.variant_name);

    return (
        <article className="store-chat-product">
            <ProductLink
                className="store-chat-product-link"
                href={product.href}
                aria-label={`View product ${product.name}, ${product.variant_name}`}
            >
                <ProductImage key={product.image} src={product.image} />
                <div className="store-chat-product-details">
                    <h3 className="product-name" dir="auto" translate="no">
                        {product.name}
                    </h3>
                    <p className="store-chat-product-summary">
                        <bdi>{product.variant_name}</bdi>
                        <strong className="product-price">
                            {formatMoney(product.price, undefined, product.currency)}
                        </strong>
                        <span>In stock</span>
                    </p>
                    {options && options.length > 0 && (
                        <p className="store-chat-product-option">
                            Also in stock <bdi>{options.join(', ')}</bdi>
                        </p>
                    )}
                </div>
                <ChevronRight aria-hidden="true" className="store-chat-product-chevron" />
            </ProductLink>
            <WishlistButton name={product.name} keys={wishKeys} />
        </article>
    );
}
