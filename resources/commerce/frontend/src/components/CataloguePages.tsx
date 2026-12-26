import { catalogue, oneCardPerProduct, products, type Product } from '../catalogue';
import { shopHref } from '../shopCatalogue';
import { RetailProductInformation, RetailWholesaleLink } from './RetailProductInformation';
import { useCatalogueProductOffer } from '../catalogue-product-offer';
import { formatNetWeight, packBreakdown } from '../../../js/data/catalogue';
import { WishlistButton } from '../../../js/components/storefront/wishlist-button';
import { ListedProductCard } from './ProductRails';
import './catalogue-pages.css';

export function CatalogueProduct({ product }: { product: Product }) {
    const { wishKeys } = useCatalogueProductOffer(product);
    const brandHref = product.brandId ? '/discover/brands/' + product.brandId : '/brands';
    const size = formatNetWeight(product.netWeightGrams);
    const pack = packBreakdown(product);
    const range = catalogue.find((group) => group.id === product.categoryId)?.products ?? [];
    const related = oneCardPerProduct(range.filter((item) =>
        item.sku !== product.sku &&
        item.active !== false &&
        (!product.productId || item.productId !== product.productId),
    )).slice(0, 5);

    return (
        <div className="page-width meridian-detail">
            <nav className="catalogue-breadcrumbs" aria-label="Breadcrumb">
                <a href="/">Home</a>
                <span aria-hidden="true">/</span>
                <a href="/products">Shop all</a>
                <span aria-hidden="true">/</span>
                <a href={shopHref(product.categoryId)}>{product.category}</a>
            </nav>
            <div className="catalogue-detail-grid">
                <header className="catalogue-detail-heading">
                    <h1 id="catalogue-product-title">{product.name}</h1>
                    <a className="catalogue-detail-brand" href={brandHref} translate="no">
                        {product.brand}
                    </a>
                </header>
                <div className="catalogue-detail-photo">
                    {product.image && <img
                        src={product.image}
                        width="720"
                        height="540"
                        alt={product.name}
                        fetchPriority="high"
                    />}
                </div>
                <section className="catalogue-detail-info" aria-label="Purchase options">
                    {(pack || size) && (
                        <p className="catalogue-detail-size">
                            {pack && `${pack} · `}{size && `${size} net weight`}
                        </p>
                    )}
                    <div className="catalogue-detail-unavailable">
                        <p>This product is currently unavailable online.</p>
                        <div className="catalogue-detail-actions">
                            <a className="button button-navy" href="/products">
                                Browse retail products
                            </a>
                            <WishlistButton name={product.name} keys={wishKeys} withLabel />
                        </div>
                    </div>
                    <RetailWholesaleLink />
                </section>
            </div>
            <div className="catalogue-detail-facts">
                <RetailProductInformation
                    name={product.name}
                    brand={product.brand}
                    brandHref={brandHref}
                    brandDescription={product.brandDescription}
                    category={product.category}
                    size={size}
                    retailUnit={product.retailUnit}
                    pieces={product.unitsPerPack}
                    pieceWeight={formatNetWeight(product.unitWeightGrams)}
                    description={product.description}
                    useCases={product.useCases}
                    food={product.foodInformation}
                />
            </div>
            {related.length > 0 && (
                <section className="catalogue-related" aria-labelledby="catalogue-related-heading">
                    <div className="catalogue-related-heading">
                        <h2 id="catalogue-related-heading">Similar products</h2>
                        <a href={shopHref(product.categoryId)}>Shop all {product.category}</a>
                    </div>
                    <ul className="retail-related-grid">
                        {related.map((item) => (
                            <ListedProductCard as="li" key={item.sku} product={item} />
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}
