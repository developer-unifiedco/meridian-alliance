import { Link } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { ChevronRight, Minus, Plus, ShoppingBag, Star, Truck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
    RetailProductInformation,
    RetailWholesaleLink,
} from '../../frontend/src/components/RetailProductInformation';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { CheckoutButton } from '@/components/storefront/checkout-button';
import { WishlistButton } from '@/components/storefront/wishlist-button';
import { ProductCard } from '@/components/storefront/product-card';
import { ProductGallery, type ProductPhoto } from '@/components/storefront/product-gallery';
import {
    ProductReviews,
    ratingCount,
    type ProductReviewsData,
} from '@/components/storefront/product-reviews';
import type { BagItem, ProductVariant, RetailPack, ShoppingProduct } from '@/data/catalogue';
import { formatNetWeight, packBreakdown, productVariantHref, retailVariantLabel } from '@/data/catalogue';
import { useStorefront } from '@/hooks/use-storefront';
import { deliveryEstimateLabel, type DeliveryEstimate } from '@/lib/delivery';
import { formatMoney } from '@/lib/money';
import { productWishKeys } from '@/storefront/wishlist-storage';

type CategoryLink = { name: string; href: string };
type VariantDetail = RetailPack & {
    stock: number | null;
    lowStockThreshold: number | null;
    earliestExpiry: string | null;
};
type Delivery = {
    fee: number | null;
    freeThreshold: number | null;
    areaRates: boolean;
    country: string;
    currency: string;
    estimate: DeliveryEstimate;
};
type Props = {
    product: ShoppingProduct;
    initialVariantId: number | null;
    description: string | null;
    brandDescription?: string | null;
    brandHref?: string | null;
    useCases?: string | null;
    foodInformation: Record<string, string>;
    photos: ProductPhoto[];
    imageMode: 'shared' | 'variant' | null;
    categories: CategoryLink[];
    categoryHref: string | null;
    similarProducts: ShoppingProduct[];
    variantDetails: Record<number, VariantDetail>;
    delivery: Delivery | null;
    savedBy: number;
    bestSellerRank: number | null;
    reviews: ProductReviewsData;
};

function PurchasePrice({
    variant,
    announce = false,
}: {
    variant: ProductVariant | undefined;
    announce?: boolean;
}) {
    const compareAt = variant?.compareAt;
    const currency = variant?.currency;
    const saving =
        variant && compareAt && compareAt > variant.price ? compareAt - variant.price : 0;
    return (
        <div
            className="product-detail-pricing"
            aria-live={announce ? 'polite' : undefined}
            aria-atomic={announce || undefined}
        >
            {variant ? (
                <>
                    <span className="product-detail-price">
                        {formatMoney(variant.price, undefined, currency)}
                    </span>
                    {saving > 0 && compareAt !== null && compareAt !== undefined && (
                        <>
                            <del className="product-detail-compare">
                                <span className="sr-only">Original price </span>
                                {formatMoney(compareAt, undefined, currency)}
                            </del>
                            <span className="product-detail-saving">
                                Save {formatMoney(saving, undefined, currency)} (
                                {Math.round((saving / compareAt) * 100)}%)
                            </span>
                        </>
                    )}
                </>
            ) : (
                <p className="product-detail-unavailable">Currently unavailable</p>
            )}
        </div>
    );
}

function PurchaseActions({
    product,
    variant,
    line,
    stockLimit,
}: {
    product: ShoppingProduct;
    variant?: ProductVariant;
    line?: BagItem;
    stockLimit: number | null;
}) {
    const { addToBag, updateQuantity } = useStorefront();
    const addRef = useRef<HTMLButtonElement>(null);
    const maxQuantity = Math.min(stockLimit ?? 99, 99);
    const canPurchase = Boolean(variant && variant.available !== false && maxQuantity > 0);

    return (
        <div className="product-detail-actions">
            <div
                className="product-detail-cart"
                data-in-cart={line ? '' : undefined}
                role={line ? 'group' : undefined}
                aria-label={line ? 'Cart quantity' : undefined}
            >
                {line && (
                    <>
                        <Button
                            className="product-detail-step"
                            aria-label={
                                line.quantity === 1 ? 'Remove from cart' : 'Decrease cart quantity'
                            }
                            onClick={() => {
                                if (line.quantity === 1) {
                                    addRef.current?.focus();
                                }
                                updateQuantity(line, -1);
                            }}
                        >
                            <Minus aria-hidden="true" />
                        </Button>
                        <span className="product-detail-quantity">
                            {line.quantity} <small>in cart</small>
                        </span>
                    </>
                )}
                <Button
                    ref={addRef}
                    className={line ? 'product-detail-step' : 'product-detail-add'}
                    aria-label={line ? 'Increase cart quantity' : undefined}
                    disabled={!canPurchase || (line?.quantity ?? 0) >= maxQuantity}
                    focusableWhenDisabled={Boolean(line)}
                    onClick={() => {
                        if (line) {
                            updateQuantity(line, 1);
                        } else {
                            addToBag(product, variant);
                        }
                    }}
                >
                    {line ? (
                        <Plus aria-hidden="true" />
                    ) : (
                        <>
                            <ShoppingBag aria-hidden="true" />
                            {canPurchase ? 'Add to cart' : 'Out of stock'}
                        </>
                    )}
                </Button>
            </div>
            <CheckoutButton
                className="product-detail-buy"
                formClassName="product-detail-buy-form"
                items={variant ? [{ variantId: variant.id, quantity: 1 }] : []}
                disabled={!canPurchase}
                label="Quick buy"
            />
        </div>
    );
}

function VariantPicker({
    variants,
    selected,
    onSelect,
    details,
}: {
    variants: ProductVariant[];
    selected: ProductVariant;
    onSelect: (value: string) => void;
    details: Record<number, VariantDetail>;
}) {
    const total = packBreakdown(selected) && formatNetWeight(selected.netWeightGrams);
    return (
        <div className="product-detail-choice">
            <p className="product-detail-variant-label">
                <strong>{variants.length > 1 ? 'Choose a pack size' : 'Pack size'}</strong>
                {variants.length === 1 && <span>{retailVariantLabel(selected)}</span>}
            </p>
            {variants.length > 1 && (
                <ChoiceDropdown
                    className="store-variant-choice"
                    label="Choose a pack size"
                    options={variants.map((variant) => ({
                        value: String(variant.id),
                        label:
                            variant.available === false || details[variant.id]?.stock === 0
                                ? `${retailVariantLabel(variant)} (out of stock)`
                                : retailVariantLabel(variant),
                    }))}
                    searchable={variants.length > 6}
                    value={selected.id}
                    onChange={onSelect}
                    popupClassName="catalogue-choice-popup"
                />
            )}
            {total && <p className="product-detail-variant-label" aria-live="polite">{total} net weight</p>}
        </div>
    );
}

function ProductHeading({
    product,
    brandHref,
    reviews,
    openReviews,
}: {
    product: ShoppingProduct;
    brandHref?: string | null;
    reviews: ProductReviewsData;
    openReviews: () => void;
}) {
    return (
        <header className="product-detail-heading">
            <h1 id="product-title">{product.name}</h1>
            <div className="product-detail-heading-meta">
                {brandHref && (
                    <Link className="product-detail-brand" href={brandHref} translate="no">
                        {product.brand}
                    </Link>
                )}
                <Button
                    aria-controls="product-reviews"
                    className="product-detail-rating"
                    onClick={openReviews}
                >
                    <Star aria-hidden="true" />
                    {reviews.average === null ? (
                        <span>Reviews</span>
                    ) : (
                        <>
                            <strong>{reviews.average.toFixed(1)}</strong>
                            <span>{ratingCount(reviews.count)}</span>
                        </>
                    )}
                </Button>
            </div>
        </header>
    );
}

function PurchaseSidebar({
    product,
    variant,
    selectVariant,
    variantDetails,
    delivery,
    savedBy,
    bestSellerRank,
    categoryHref,
}: {
    product: ShoppingProduct;
    variant: ProductVariant | undefined;
    selectVariant: (value: string) => void;
    variantDetails: Record<number, VariantDetail>;
    delivery: Delivery | null;
    savedBy: number;
    bestSellerRank: number | null;
    categoryHref: string | null;
}) {
    const { bag, openInfo } = useStorefront();
    const details = variant ? variantDetails[variant.id] : undefined;
    const stock = details?.stock ?? null;
    const soldOut = variant?.available === false || stock === 0;
    const lowStock = stock !== null && stock > 0 && stock <= (details?.lowStockThreshold ?? 5);
    const category = product.subcategory || product.category;
    const line =
        variant &&
        bag.find(
            (item) =>
                item.id === product.id &&
                (item.variantId ?? product.variants[0]?.id) === variant.id,
        );

    return (
        <div className="product-detail-sidebar">
            <section className="product-detail-purchase" aria-label="Purchase options">
                <div className="product-detail-commercial">
                    <PurchasePrice variant={variant} announce />
                    {variant && (soldOut || stock !== null) && (
                        <p
                            className="product-detail-stock"
                            data-status={soldOut ? 'out' : lowStock ? 'low' : 'in'}
                            aria-live="polite"
                        >
                            {soldOut
                                ? 'Out of stock'
                                : lowStock
                                  ? `Only ${stock} left`
                                  : 'In stock'}
                        </p>
                    )}
                </div>
                {variant && (
                    <VariantPicker
                        variants={product.variants}
                        selected={variant}
                        onSelect={selectVariant}
                        details={variantDetails}
                    />
                )}
                {variant && (
                    <PurchaseActions
                        product={product}
                        variant={variant}
                        line={line}
                        stockLimit={stock}
                    />
                )}
                <WishlistButton
                    name={product.name}
                    keys={productWishKeys(product)}
                    withLabel
                    className="product-detail-save"
                />
                {savedBy > 0 && (
                    <p className="product-detail-social">
                        Saved by {savedBy} {savedBy === 1 ? 'customer' : 'customers'}
                    </p>
                )}
                <p className="sr-only" role="status">
                    {line ? `In bag: ${line.quantity}` : '0 in bag'}
                </p>
                <div className="product-detail-fulfilment">
                    <Button
                        className="product-detail-delivery"
                        onClick={() => openInfo('policies')}
                    >
                        <Truck aria-hidden="true" />
                        <span>Delivery &amp; returns</span>
                        <ChevronRight aria-hidden="true" />
                    </Button>
                    {delivery && (
                        <p className="product-detail-delivery-fee">
                            {delivery.country} ·{' '}
                            {delivery.areaRates || delivery.fee === null
                                ? 'Delivery fee depends on your area'
                                : delivery.fee === 0
                                  ? 'Free delivery'
                                  : formatMoney(delivery.fee, undefined, delivery.currency) +
                                    ' delivery'}
                            {delivery.fee !== 0 && delivery.freeThreshold !== null && (
                                <>
                                    {' '}
                                    · Free from{' '}
                                    {formatMoney(
                                        delivery.freeThreshold,
                                        undefined,
                                        delivery.currency,
                                    )}
                                </>
                            )}
                            {deliveryEstimateLabel(delivery.estimate) && (
                                <> · {deliveryEstimateLabel(delivery.estimate)}</>
                            )}
                        </p>
                    )}
                </div>
                {(bestSellerRank !== null || product.badge?.trim()) && (
                    <div className="product-detail-badge">
                        <div>
                            <strong>
                                {bestSellerRank === null
                                    ? product.badge
                                    : `#${bestSellerRank} bestseller`}
                            </strong>
                            {bestSellerRank !== null && (
                                <span>In {category} over the last 90 days</span>
                            )}
                        </div>
                        {categoryHref && (
                            <Link href={categoryHref}>
                                Shop category <ChevronRight aria-hidden="true" />
                            </Link>
                        )}
                    </div>
                )}
            </section>
            <RetailWholesaleLink />
        </div>
    );
}

function ProductDetailsContent({
    product,
    initialVariantId,
    description,
    brandDescription,
    brandHref,
    useCases,
    foodInformation,
    photos,
    imageMode,
    categories,
    categoryHref,
    similarProducts,
    variantDetails,
    delivery,
    savedBy,
    bestSellerRank,
    reviews,
}: Props) {
    const [variantId, setVariantId] = useState(
        initialVariantId === null ? '' : String(initialVariantId),
    );
    useEffect(() => {
        setVariantId(initialVariantId === null ? '' : String(initialVariantId));
    }, [initialVariantId]);
    const variant =
        product.variants.find((option) => String(option.id) === variantId) ??
        product.variants.find(
            (option) => option.available !== false && variantDetails[option.id]?.stock !== 0,
        ) ??
        product.variants[0];
    const packageDetails = variant ? variantDetails[variant.id] : undefined;
    const variantPhotos = variant ? photos.filter((photo) => photo.variantId === variant.id) : [];
    const sharedPhotos = photos.filter((photo) => photo.variantId === null);
    const gallery =
        imageMode === 'variant' && variantPhotos.length > 0
            ? variantPhotos
            : [...variantPhotos, ...sharedPhotos];
    const category = product.subcategory || product.category;
    const reviewsRef = useRef<HTMLDetailsElement>(null);
    const sharePath = productVariantHref(product.href, variant?.id);

    function selectVariant(id: string) {
        setVariantId(id);
        const url = new URL(window.location.href);
        url.searchParams.set('variant', id);
        window.history.replaceState(window.history.state, '', url);
    }

    function openReviews() {
        if (!reviewsRef.current) return;
        reviewsRef.current.open = true;
        reviewsRef.current.scrollIntoView({ block: 'start' });
        reviewsRef.current.querySelector('summary')?.focus({ preventScroll: true });
    }

    return (
        <main id="main" tabIndex={-1} className="product-details-page">
            <div className="wrap product-detail-main">
                <nav className="product-detail-breadcrumbs" aria-label="Breadcrumb">
                    <ol>
                        <li>
                            <Link href="/">Home</Link>
                        </li>
                        <li>
                            <ChevronRight aria-hidden="true" />
                            <Link href="/products">Shop all</Link>
                        </li>
                        {categories.map(({ name, href }) => (
                            <li key={href}>
                                <ChevronRight aria-hidden="true" />
                                <Link href={href}>{name}</Link>
                            </li>
                        ))}
                        <li aria-current="page">
                            <ChevronRight aria-hidden="true" />
                            <span>{product.name}</span>
                        </li>
                    </ol>
                </nav>

                <div className="product-detail-layout">
                    <ProductHeading
                        product={product}
                        brandHref={brandHref}
                        reviews={reviews}
                        openReviews={openReviews}
                    />
                    <ProductGallery
                        key={variant?.id}
                        photos={gallery}
                        name={product.name}
                        sharePath={sharePath}
                    />
                    <PurchaseSidebar
                        product={product}
                        variant={variant}
                        selectVariant={selectVariant}
                        variantDetails={variantDetails}
                        delivery={delivery}
                        savedBy={savedBy}
                        bestSellerRank={bestSellerRank}
                        categoryHref={categoryHref}
                    />
                </div>
                <div className="product-detail-information">
                    <RetailProductInformation
                        name={product.name}
                        brand={product.brand}
                        brandHref={brandHref}
                        brandDescription={brandDescription}
                        category={category}
                        size={formatNetWeight(packageDetails?.netWeightGrams)}
                        retailUnit={packageDetails?.retailUnit}
                        pieces={packageDetails?.unitsPerPack}
                        pieceWeight={formatNetWeight(packageDetails?.unitWeightGrams)}
                        description={description}
                        useCases={useCases}
                        food={foodInformation}
                        earliestExpiry={packageDetails?.earliestExpiry}
                    />
                    <ProductReviews
                        href={product.href}
                        variantId={variant?.id}
                        reviews={reviews}
                        panelRef={reviewsRef}
                    />
                </div>
            </div>

            {similarProducts.length > 0 && (
                <section
                    className="product-detail-similar retail-related"
                    aria-labelledby="similar-products"
                >
                    <div className="wrap">
                        <div className="product-detail-similar-heading">
                            <h2 id="similar-products">Similar products</h2>
                            {categoryHref && (
                                <Link className="text-link" href={categoryHref}>
                                    Shop all {category}
                                    <ChevronRight aria-hidden="true" />
                                </Link>
                            )}
                        </div>
                        <ul className="retail-related-grid">
                            {similarProducts.map((item) => (
                                <ProductCard as="li" key={item.id} product={item} />
                            ))}
                        </ul>
                    </div>
                </section>
            )}
        </main>
    );
}

export default function ProductDetails(props: Props) {
    return (
        <ProductDetailsContent key={`${props.product.id}:${props.product.currency}`} {...props} />
    );
}
