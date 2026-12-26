import { Check, ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ChoiceDropdown } from '../choice-dropdown';
import { formatNetWeight, packBreakdown, productVariantHref, retailVariantLabel, type ProductVariant, type ShoppingProduct } from '../../data/catalogue';
import { useIsMobile } from '../../hooks/use-mobile';
import { useStorefront } from '../../hooks/storefront-state';
import { bagLimit } from '../../storefront/bag-storage';
import { MobileRetailPurchase } from './mobile-retail-purchase';
import { OfferPrice } from './offer-price';
import '../../../css/retail-card-purchase.css';

export function useRetailCardSelection(product?: ShoppingProduct, preferredVariantId?: number) {
    const [selectedId, setSelectedId] = useState('');
    const variants = product?.variants ?? [];
    const variant =
        variants.find(({ id, available }) => String(id) === selectedId && available !== false) ??
        variants.find(({ id, available }) => id === preferredVariantId && available !== false) ??
        variants.find(({ available }) => available !== false) ??
        variants[0];

    return { variant, setSelectedId };
}

function cardSizeLabel(variant: ProductVariant) {
    const pack = packBreakdown(variant);
    const total = formatNetWeight(variant.netWeightGrams);
    return pack && total ? `${pack} (${total})` : retailVariantLabel(variant);
}

export function RetailCardPurchase({
    product,
    name,
    href,
    loading = false,
    selection,
}: {
    product?: ShoppingProduct;
    name: string;
    href: string;
    loading?: boolean;
    selection?: ReturnType<typeof useRetailCardSelection>;
}) {
    const { addToBag, bag, readOnly } = useStorefront();
    const mobile = useIsMobile();
    const localSelection = useRetailCardSelection(product);
    const { variant: selected, setSelectedId } = selection ?? localSelection;
    const variants = product?.variants ?? [];
    const line =
        product && selected
            ? bag.find(
                  (line) =>
                      line.id === product.id && (line.variantId ?? variants[0]?.id) === selected.id,
              )
            : undefined;
    const quantity = line?.quantity ?? 0;
    const [addAttempt, setAddAttempt] = useState<{ variantId: number; quantity: number }>();
    const added = addAttempt !== undefined && selected?.id === addAttempt.variantId && quantity > addAttempt.quantity;
    useEffect(() => {
        if (!addAttempt) return;
        const timer = window.setTimeout(() => setAddAttempt(undefined), added ? 1500 : 5000);
        return () => window.clearTimeout(timer);
    }, [addAttempt, added]);

    if (mobile && selection) {
        return (
            <MobileRetailPurchase
                product={product}
                name={name}
                selected={selected}
                setSelectedId={setSelectedId}
                line={line}
                loading={loading}
            />
        );
    }

    const soldOut = selected?.available === false;
    const cartLabel = added ? 'Added' : soldOut ? 'Sold out' : quantity >= 99 ? 'Cart limit reached' : 'Add to cart';
    const viewHref = product && selected ? productVariantHref(product.href, selected.id) : href;
    const total = !selection && selected && packBreakdown(selected) && formatNetWeight(selected.netWeightGrams);
    const sizeLabel = selection ? cardSizeLabel : retailVariantLabel;
    const sizes = variants.map((variant) => sizeLabel(variant));
    const sizeText = selected
        ? sizeLabel(selected)
        : selection && (loading ? 'Loading sizes…' : 'Size unavailable');
    const price = (
        <div className="retail-card-price-row">
            {selected ? <OfferPrice variant={selected} showSaving={!selection} /> : (
                <span className="retail-card-availability">{loading ? 'Loading price…' : 'Price unavailable'}</span>
            )}
            {quantity > 0 && <span className={selection ? 'sr-only' : 'retail-card-quantity'}>{quantity} in cart</span>}
        </div>
    );
    const size = variants.length > 1 ? (
        <ChoiceDropdown
            label={`Pack size for ${name}`}
            options={variants.map((variant, index) => {
                const text = sizes[index];
                const sameSize = selection && sizes.indexOf(text) !== sizes.lastIndexOf(text);
                const label = sameSize && variant.name !== text ? `${text} · ${variant.name}` : text;
                return {
                    value: String(variant.id),
                    disabled: variant.available === false,
                    label: variant.available === false ? `${label} · Sold out` : label,
                };
            })}
            value={selected?.id ?? ''}
            onChange={(id) => {
                setAddAttempt(undefined);
                setSelectedId(id);
            }}
            searchable={variants.length > 6}
            spaceBelow={Math.min(260, 18 + variants.length * 44 + (variants.length > 6 ? 44 : 0))}
            className="retail-card-variant"
            popupClassName="retail-card-variant-menu"
            renderItem={({ label }) => <span dir="auto">{label}</span>}
        />
    ) : (
        <p className="retail-card-variant-name"><span dir="auto">{sizeText}</span></p>
    );
    const actions = (
        <div className="retail-card-actions">
            {!selection && (
                <a
                    className="retail-card-action retail-card-view"
                    href={viewHref}
                    aria-label={`View product: ${name}`}
                >
                    View product
                </a>
            )}
            <button
                type="button"
                className="retail-card-action retail-card-add"
                disabled={readOnly || !product || !selected || soldOut || quantity >= 99}
                aria-label={`${cartLabel}: ${name}${selected ? `, ${selected.name}` : ''}`}
                onClick={() => {
                    if (!product || !selected) return;
                    if (quantity > 0 || bag.length < bagLimit) {
                        setAddAttempt({ variantId: selected.id, quantity });
                    }
                    addToBag(product, selected);
                }}
            >
                {!added && !soldOut && <ShoppingCart aria-hidden="true" />}
                {selection && cartLabel === 'Add to cart' ? 'Add' : cartLabel}
                {added && <Check aria-hidden="true" />}
            </button>
        </div>
    );

    return (
        <div className="retail-card-purchase" data-single-action={selection ? '' : undefined}>
            {selection ? (
                <>
                    {size}
                    <div className="retail-card-footer">
                        {price}
                        {actions}
                    </div>
                </>
            ) : (
                <>
                    {price}
                    {size}
                    {total && <p className="retail-card-net-weight" aria-live="polite">{total} net weight</p>}
                    {actions}
                </>
            )}
        </div>
    );
}
