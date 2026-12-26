import { catalogue, oneCardPerProduct, productHref, products, selectedProducts, type Product } from '../catalogue';
import { shopHref } from '../shopCatalogue';
import { useCatalogueProductOffer } from '../catalogue-product-offer';
import { localText, type HomeSection, type Language } from '../../../js/data/page-management';
import type { ComponentType } from 'react';
import { RetailProductCard, type ProductCardLinkProps } from '../../../js/components/storefront/retail-product-card';
import { productWishKeys } from '../../../js/storefront/wishlist-storage';
import { productAssetUrl, type ShoppingProduct } from '../../../js/data/catalogue';

const featuredRows = [
    {
        id: 'milk-candies',
        title: 'Milk candies',
        products: catalogue[0].products,
    },
    {
        id: 'pralines',
        title: 'Chocolate & snacks',
        products: [...catalogue[3].products, ...catalogue[2].products],
    },
    {
        id: 'fruit-jellies',
        title: 'Fruit jellies',
        products: catalogue[1].products,
    },
];

function Icon({ name }: { name: string }) {
    return (
        <svg className="icon" aria-hidden="true">
            <use href={`#icon-${name}`} />
        </svg>
    );
}

export function ListedProductCard({
    product,
    parkurAnchor = false,
    as,
    link,
}: {
    product: Product;
    parkurAnchor?: boolean;
    as?: 'article' | 'li';
    link?: ComponentType<ProductCardLinkProps>;
}) {
    const { offer, preferredVariantId, loading, wishKeys } = useCatalogueProductOffer(product);

    return (
        <RetailProductCard
            product={offer}
            name={product.name}
            brand={product.brand}
            sku={product.sku}
            image={product.image || productAssetUrl(offer?.image ?? '')}
            href={productHref(product)}
            id={parkurAnchor && product.code === 'A521' ? 'parkur-mini' : undefined}
            wishKeys={wishKeys}
            preferredVariantId={preferredVariantId}
            loading={loading}
            as={as}
            link={link}
        />
    );
}

export function ShopProductCard({ offer }: { offer: ShoppingProduct }) {
    const legacy = products.find(({ sku }) => sku === offer.variants[0]?.sku) ??
        products.find(({ sku }) => offer.skus?.includes(sku));

    return (
        <RetailProductCard
            product={offer}
            name={offer.name}
            brand={offer.brand}
            image={productAssetUrl(offer.image) || legacy?.image || ''}
            href={offer.href}
            id={legacy?.code === 'A521' ? 'parkur-mini' : undefined}
            as="li"
            wishKeys={productWishKeys(offer)}
        />
    );
}

function ProductRail({
    id,
    title,
    products,
    href,
}: {
    id: string;
    title: string;
    products: Product[];
    href: string;
}) {
    return (
        <section
            className="product-section page-width"
            id={id}
            aria-labelledby={`${id}-heading`}
            data-rail=""
        >
            <div className="section-heading">
                <div className="section-title">
                    <h2 id={`${id}-heading`}>{title}</h2>
                    <a
                        className="text-link"
                        href={href}
                        aria-label={`View all ${title.toLowerCase()}`}
                    >
                        View all
                    </a>
                </div>
                <div className="rail-actions">
                    <button
                        type="button"
                        className="rail-arrow"
                        data-scroll="-1"
                        aria-label={`Previous ${title} products`}
                        disabled
                    >
                        <Icon name="left" />
                    </button>
                    <button
                        type="button"
                        className="rail-arrow"
                        data-scroll="1"
                        aria-label={`Next ${title} products`}
                        disabled
                    >
                        <Icon name="right" />
                    </button>
                </div>
            </div>
            <ul className="product-rail">
                {oneCardPerProduct(products.filter((product) => product.active !== false)).map(
                    (product) => (
                        <ListedProductCard
                            as="li"
                            key={product.code}
                            product={product}
                            parkurAnchor={id === 'pralines'}
                        />
                    ),
                )}
            </ul>
        </section>
    );
}

export function ProductSection({
    section,
    language,
}: {
    section: HomeSection;
    language: Language;
}) {
    const original = featuredRows.find(({ id }) => id === section.id);
    const products =
        section.productIds === null
            ? (original?.products ?? [])
            : selectedProducts(section.productIds);
    const title = localText(
        section.title || original?.title || 'Range showcase',
        section.titleAr,
        language,
    );
    const href = original
        ? shopHref(section.id === 'pralines' ? 'chocolate-and-snacks' : section.id)
        : '/products';
    return (
        <ProductRail
            id={section.id === 'range' ? 'featured-range' : section.id}
            title={title}
            products={products}
            href={href}
        />
    );
}
