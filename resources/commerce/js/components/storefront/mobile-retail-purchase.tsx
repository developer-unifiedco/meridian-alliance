import { Button } from '@ui-sdk/react/button';
import {
    Drawer,
    DrawerBackdrop,
    DrawerClose,
    DrawerContent,
    DrawerDescription,
    DrawerTitle,
} from '@ui-sdk/react/drawer';
import { ChevronDown, Minus, Plus, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import {
    formatNetWeight,
    packBreakdown,
    retailVariantLabel,
    type BagItem,
    type ProductVariant,
    type ShoppingProduct,
} from '../../data/catalogue';
import { useStorefront } from '../../hooks/storefront-state';
import { formatMoney } from '../../lib/money';
import { OfferPrice } from './offer-price';

export function MobileRetailPurchase({
    product,
    name,
    selected,
    setSelectedId,
    line,
    loading,
}: {
    product?: ShoppingProduct;
    name: string;
    selected?: ProductVariant;
    setSelectedId: (id: string) => void;
    line?: BagItem;
    loading: boolean;
}) {
    const { addToBag, updateQuantity, readOnly } = useStorefront();
    const [open, setOpen] = useState(false);
    const plus = useRef<HTMLButtonElement>(null);
    const opener = useRef<HTMLElement | null>(null);
    const sheetId = useId();
    const variants = product?.variants ?? [];
    const multiple = variants.length > 1;
    const quantity = line?.quantity ?? 0;
    const choosingSize = multiple && quantity === 0;
    const soldOut = selected?.available === false;
    const size = selected
        ? (packBreakdown(selected) ??
          formatNetWeight(selected.netWeightGrams) ??
          selected.name)
        : loading
          ? 'Loading sizes…'
          : 'Size unavailable';

    function openSizes(trigger: HTMLElement) {
        opener.current = trigger;
        setOpen(true);
    }

    const purchase = (
        <div className="retail-mobile-purchase">
            {multiple && quantity > 0 && !readOnly ? (
                <Button
                    className="retail-mobile-size retail-mobile-size-button"
                    aria-label={`Pack size for ${name}`}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    aria-controls={open ? sheetId : undefined}
                    onClick={(event) => openSizes(event.currentTarget)}
                >
                    <span dir="auto">{size}</span>
                    <ChevronDown aria-hidden="true" size={12} />
                </Button>
            ) : (
                <p className="retail-mobile-size" dir="auto">
                    {size}
                </p>
            )}
            <div
                className="retail-mobile-footer"
                data-in-cart={quantity > 0 ? '' : undefined}
            >
                <div className="retail-card-price-row">
                    {selected ? (
                        <OfferPrice variant={selected} showSaving={false} compact />
                    ) : (
                        <span className="retail-card-availability">
                            {loading ? 'Loading price…' : 'Price unavailable'}
                        </span>
                    )}
                    {soldOut && (
                        <span className="retail-card-availability">Sold out</span>
                    )}
                </div>
                <div className="retail-mobile-quantity">
                    {line && (
                        <>
                            <Button
                                className="retail-mobile-cart-button retail-mobile-minus"
                                aria-label={`Decrease quantity: ${name}`}
                                disabled={readOnly}
                                onClick={() => {
                                    if (quantity === 1)
                                        plus.current?.focus({ preventScroll: true });
                                    updateQuantity(line, -1);
                                }}
                            >
                                <Minus aria-hidden="true" size={17} />
                            </Button>
                            <span className="retail-mobile-count" role="status">
                                {quantity}
                                <span className="sr-only"> in cart</span>
                            </span>
                        </>
                    )}
                    <Button
                        ref={plus}
                        className="retail-mobile-cart-button retail-mobile-plus"
                        aria-label={
                            choosingSize
                                ? `Choose a pack size for ${name}`
                                : quantity
                                  ? `Increase quantity: ${name}`
                                  : `Add to cart: ${name}`
                        }
                        aria-haspopup={choosingSize ? 'dialog' : undefined}
                        aria-expanded={choosingSize ? open : undefined}
                        aria-controls={choosingSize && open ? sheetId : undefined}
                        disabled={
                            readOnly ||
                            !product ||
                            !selected ||
                            soldOut ||
                            quantity >= 99
                        }
                        onClick={(event) => {
                            if (line) updateQuantity(line, 1);
                            else if (choosingSize) openSizes(event.currentTarget);
                            else if (product && selected) addToBag(product, selected);
                        }}
                    >
                        <Plus aria-hidden="true" size={19} />
                    </Button>
                </div>
            </div>
        </div>
    );

    if (!multiple || !product) return purchase;

    return (
        <Drawer driver="pointer" open={open} onOpenChange={setOpen}>
            {purchase}
            <DrawerBackdrop className="retail-size-backdrop" />
            <DrawerContent
                id={sheetId}
                className="retail-size-sheet"
                initialFocus="content"
                finalFocus={() => opener.current}
                data-storefront-translate=""
            >
                <div className="retail-size-header">
                    <div>
                        <DrawerTitle>Choose a pack size</DrawerTitle>
                        <DrawerDescription>{name}</DrawerDescription>
                    </div>
                    <DrawerClose
                        className="retail-size-close"
                        aria-label="Close pack sizes"
                        data-drawer-no-drag=""
                    >
                        <X aria-hidden="true" size={20} />
                    </DrawerClose>
                </div>
                <ul className="retail-size-options" aria-label="Pack sizes" data-drawer-no-drag="">
                    {variants.map((variant) => {
                        const label = retailVariantLabel(variant);
                        const price = formatMoney(
                            variant.price,
                            undefined,
                            variant.currency,
                        );
                        const unavailable = variant.available === false;

                        return (
                            <li key={variant.id}>
                                <Button
                                    className="retail-size-option"
                                    disabled={readOnly || unavailable}
                                    aria-label={
                                        unavailable
                                            ? undefined
                                            : `Add to cart: ${label}, ${price}`
                                    }
                                    onClick={() => {
                                        setSelectedId(String(variant.id));
                                        addToBag(product, variant);
                                        setOpen(false);
                                    }}
                                >
                                    <span dir="auto">{label}</span>
                                    <strong>{unavailable ? 'Sold out' : price}</strong>
                                    <Plus aria-hidden="true" size={17} />
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            </DrawerContent>
        </Drawer>
    );
}
