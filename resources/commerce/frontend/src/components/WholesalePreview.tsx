import { Button } from '@ui-sdk/react/button';
import { useWholesale, type WholesaleProduct } from '../wholesale';
import { useStorefrontContent } from '../storefront-translation';

function WholesalePreviewCard({ product }: { product: WholesaleProduct }) {
    const name = /^\d+ × 1 kg$/.test(product.pack)
        ? product.name.replace(/\s+·\s+(?:1 kg pack|عبوة 1 كغ)$/i, '')
        : product.name;

    return (
        <li className="trade-card">
            <div className="trade-card-photo">
                {product.image && (
                    <img
                        src={product.image}
                        width="256"
                        height="176"
                        alt=""
                        loading="lazy"
                        decoding="async"
                    />
                )}
            </div>
            <div className="trade-card-info">
                {product.brand && <p className="trade-card-brand">{product.brand}</p>}
                <h4>
                    <Button
                        className="trade-card-trigger"
                        data-product={product.code}
                        aria-label={`View ${name}`}
                        aria-haspopup="dialog"
                    >
                        {name}
                    </Button>
                </h4>
                <div className="trade-card-footer">
                    {product.pack && (
                        <p className="trade-carton-value">
                            <bdi dir="ltr">{product.pack}</bdi> per carton
                        </p>
                    )}
                    <svg className="icon" aria-hidden="true">
                        <use href="#icon-right" />
                    </svg>
                </div>
            </div>
        </li>
    );
}

export function WholesalePreview({
    heading,
    productIds,
}: {
    heading?: string;
    productIds: number[] | null;
}) {
    const { catalogue } = useWholesale();
    const local = useStorefrontContent()?.wholesaleGroups;
    const available =
        local?.flatMap(({ id, products }) =>
            products.map((product) => ({
                ...product,
                code: product.sku,
                categoryId: id,
            })),
        ) ??
        catalogue?.groups.flatMap((group) => group.products) ??
        [];
    const byProduct = new Map<number, WholesaleProduct>();
    for (const product of available) {
        if (!byProduct.has(product.productId)) byProduct.set(product.productId, product);
    }
    const listings =
        productIds === null
            ? [...byProduct.values()].slice(0, 4)
            : productIds.flatMap((id) => byProduct.get(id) ?? []);
    return (
        <section
            className="trade trade-preview"
            id="wholesale"
            aria-labelledby="trade-heading"
            tabIndex={-1}
        >
            <div className="page-width trade-preview-layout">
                <div className="trade-intro">
                    <h2 id="trade-heading">Wholesale</h2>
                    <p className="trade-pitch">
                        Colour for the candy aisle.{' '}
                        <span>
                            <strong>Crunch</strong> for the checkout.
                        </span>
                    </p>
                    <p>
                        Pair Azov fruit jellies and creamy milk candies with chocolate pralines and
                        Parkur Mini bars.
                    </p>
                    <p>
                        Mix cartons across the range and request a quotation for your delivery
                        country.
                    </p>
                    <a className="button button-navy trade-browse" href="/wholesale">
                        Build Your Wholesale Quote
                        <svg className="icon" aria-hidden="true">
                            <use href="#icon-right" />
                        </svg>
                    </a>
                </div>
                {listings.length > 0 && (
                    <div className="trade-best-sellers">
                        <h3 id="trade-best-sellers-heading">
                            {heading || 'From the wholesale catalogue'}
                        </h3>
                        <ul aria-labelledby="trade-best-sellers-heading">
                            {listings.map((product) => (
                                <WholesalePreviewCard key={product.sku} product={product} />
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </section>
    );
}
