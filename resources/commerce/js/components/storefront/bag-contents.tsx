import { Button } from '@ui-sdk/react/button';
import { Link, usePage } from '@inertiajs/react';
import { useEffect, useId, useRef, useState } from 'react';
import { CheckoutButton } from '@/components/storefront/checkout-button';
import { ArrowIcon } from '@/components/storefront/icons';
import {
    ShoppingCountry,
    type ShoppingCountryState,
} from '@/components/storefront/shopping-country';
import { StorefrontLink } from '@/components/storefront/storefront-link';
import { productAssetUrl } from '@/data/catalogue';
import { useStorefront } from '@/hooks/storefront-state';
import { formatMoney } from '@/lib/money';

export function BagContents({ page = false }: { page?: boolean }) {
    const countryId = useId();
    const country = usePage<{ shoppingCountry?: ShoppingCountryState }>().props.shoppingCountry
        ?.current;
    const {
        bag,
        bagQuote,
        bagChecking,
        bagQuoteFailed,
        refreshBag,
        updateQuantity,
        removeFromBag,
        closeBag,
        browse,
    } = useStorefront();
    const lastCountry = useRef(country?.code);
    const [countryChanged, setCountryChanged] = useState(false);

    useEffect(() => {
        if (lastCountry.current !== country?.code) {
            lastCountry.current = country?.code;
            setCountryChanged(true);
        }
    }, [country?.code]);

    const money = (amount: number) => formatMoney(amount / 1000, undefined, bagQuote?.currency);
    const purchasable = bag.flatMap(({ offer, quantity }) =>
        offer && quantity <= offer.availableQuantity ? [{ offer, quantity }] : [],
    );
    const needsReview = purchasable.length !== bag.length;
    const subtotal = purchasable.reduce(
        (sum, { offer, quantity }) => sum + offer.unitAmount * quantity,
        0,
    );
    const showUnavailable = !bagChecking && !bagQuoteFailed;
    const quote = bagQuote?.countryCode && {
        country: bagQuote.countryCode,
        currency: bagQuote.currency ?? undefined,
        prices: Object.fromEntries(
            purchasable.map(({ offer }) => [offer.variantId, offer.unitAmount]),
        ),
    };

    const lines = (
        <>
            {(!page || bag.length > 0) && (
                <div className="bag-market">
                    {country ? (
                        <>
                            <label htmlFor={countryId}>Shopping country</label>
                            <ShoppingCountry id={countryId} label="Shopping country" />
                        </>
                    ) : (
                        <p>No shopping country is currently available.</p>
                    )}
                </div>
            )}
            {bag.length ? (
                <>
                    <div className="bag-feedback" role="status" aria-atomic="true">
                        {bagChecking
                            ? 'Checking prices and stock…'
                            : bagQuoteFailed
                              ? 'Couldn’t check the bag. Try again to continue.'
                              : countryChanged && bagQuote && country
                                ? 'Bag updated for ' + country.name + '.'
                                : null}
                    </div>
                    {bagQuoteFailed && (
                        <button type="button" className="text-link" onClick={refreshBag}>
                            Try again
                        </button>
                    )}
                    <ul className="bag-lines" aria-label="Bag items" aria-busy={bagChecking}>
                        {bag.map((line) => {
                            const { offer, productName, variantName, quantity } = line;
                            const name = variantName
                                ? [productName, variantName].join(', ')
                                : productName;
                            const lineTotal = offer ? offer.unitAmount * quantity : null;
                            const problem =
                                showUnavailable &&
                                (!offer
                                    ? 'Unavailable in this country.'
                                    : offer.availableQuantity === 0
                                      ? 'Out of stock in this country.'
                                      : quantity > offer.availableQuantity
                                        ? 'Only ' + offer.availableQuantity + ' available.'
                                        : null);

                            return (
                                <li
                                    className="bag-line bag-quoted-line"
                                    key={[line.id, line.variantId].join(':')}
                                >
                                    {offer?.image && (
                                        <img
                                            className="bag-image"
                                            src={productAssetUrl(offer.image)}
                                            alt=""
                                            width={75}
                                            height={85}
                                            loading="lazy"
                                        />
                                    )}
                                    <div className="bag-line-body">
                                        <h3>
                                            {offer ? (
                                                <StorefrontLink
                                                    className="bag-product-link"
                                                    href={offer.href}
                                                    onClick={closeBag}
                                                >
                                                    {productName}
                                                </StorefrontLink>
                                            ) : (
                                                productName
                                            )}
                                        </h3>
                                        {variantName && <p>{variantName}</p>}
                                        {offer && (
                                            <p className="bag-line-price">
                                                {offer.regularAmount !== null && (
                                                    <del>{money(offer.regularAmount)}</del>
                                                )}
                                                <strong>{money(offer.unitAmount)}</strong> per item
                                            </p>
                                        )}
                                        {offer?.regularAmount != null && (
                                            <p className="bag-line-saving">
                                                Save {money(offer.regularAmount - offer.unitAmount)}{' '}
                                                per item
                                            </p>
                                        )}
                                        {problem && <p className="bag-line-problem">{problem}</p>}
                                        <div className="quantity">
                                            <button
                                                type="button"
                                                aria-label={'Decrease ' + name + ' quantity'}
                                                onClick={() => updateQuantity(line, -1)}
                                            >
                                                −
                                            </button>
                                            <span>{quantity}</span>
                                            <button
                                                type="button"
                                                aria-label={'Increase ' + name + ' quantity'}
                                                disabled={
                                                    !offer || quantity >= offer.availableQuantity
                                                }
                                                onClick={() => updateQuantity(line, 1)}
                                            >
                                                +
                                            </button>
                                            {offer &&
                                                offer.availableQuantity > 0 &&
                                                quantity > offer.availableQuantity && (
                                                    <button
                                                        type="button"
                                                        className="bag-use-available"
                                                        onClick={() =>
                                                            updateQuantity(
                                                                line,
                                                                offer.availableQuantity - quantity,
                                                            )
                                                        }
                                                    >
                                                        Use {offer.availableQuantity}
                                                    </button>
                                                )}
                                        </div>
                                    </div>
                                    <div className="bag-line-end">
                                        {lineTotal !== null && !problem && (
                                            <strong>{money(lineTotal)}</strong>
                                        )}
                                        <button
                                            type="button"
                                            className="remove-item"
                                            aria-label={'Remove ' + name}
                                            onClick={() => removeFromBag(line)}
                                        >
                                            Remove
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </>
            ) : bagChecking ? (
                <p className="empty-state" role="status">Loading your bag…</p>
            ) : bagQuoteFailed ? (
                <div className="empty-state">
                    <p role="status">Couldn’t load your bag.</p>
                    <Button type="button" onClick={refreshBag} className="secondary-button">Try again</Button>
                </div>
            ) : (
                <p className="empty-state">Your bag is empty.</p>
            )}
        </>
    );
    const summary = bag.length > 0 && (
        <>
            {bagQuote && purchasable.length > 0 && (
                <div className="bag-total">
                    <span>{needsReview ? 'Available items subtotal' : 'Subtotal'}</span>
                    <strong>{money(subtotal)}</strong>
                </div>
            )}
            {bagQuote?.canCheckout && needsReview && (
                <p className="bag-feedback">Update or remove unavailable quantities to continue.</p>
            )}
            {bagQuote && !bagQuote.canCheckout && (
                <p className="bag-feedback">
                    Checkout is currently unavailable in {country?.name ?? 'this country'}.
                </p>
            )}
            <CheckoutButton
                className="button w-full"
                formClassName="bag-checkout"
                bagQuote={quote || undefined}
                items={purchasable.map(({ offer, quantity }) => ({
                    variantId: offer.variantId,
                    quantity,
                }))}
                disabled={!bagQuote?.canCheckout || needsReview || bagChecking}
                label="Checkout"
                onError={refreshBag}
                onSuccess={closeBag}
            />
        </>
    );

    if (page) {
        return (
            <div className="meridian-bag-layout" data-empty={bag.length === 0}>
                <section className="checkout-panel meridian-bag-items" aria-label="Your items">
                    {lines}
                    <Link className="checkout-text-action bag-browse" href="/products">
                        Continue shopping <ArrowIcon />
                    </Link>
                </section>
                {summary && (
                    <aside
                        className="checkout-panel meridian-bag-summary"
                        aria-labelledby="bag-summary-title"
                    >
                        <h2 id="bag-summary-title">Bag summary</h2>
                        {summary}
                        <p className="checkout-muted">
                            Delivery and discounts are calculated at checkout.
                        </p>
                    </aside>
                )}
            </div>
        );
    }

    return (
        <>
            {lines}
            {summary}
            <button
                type="button"
                className="text-link bag-continue"
                onClick={() => {
                    closeBag();
                    browse();
                }}
            >
                Shop sweets and snacks <ArrowIcon />
            </button>
        </>
    );
}
