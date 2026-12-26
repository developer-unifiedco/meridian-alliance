import type { ProductVariant } from '@/data/catalogue';
import { formatMoney } from '../../lib/money';

type Price = Pick<ProductVariant, 'price' | 'currency' | 'compareAt'>;

export function OfferSaving({ variant, compactOnMobile = false }: { variant: Price; compactOnMobile?: boolean }) {
    const { price, currency, compareAt } = variant;
    if (compareAt == null || compareAt <= price) return null;

    const saved = formatMoney(compareAt - price, undefined, currency);
    const percent = Math.round(100 * (compareAt - price) / compareAt);

    return (
        <span className="retail-offer-saving">
            {compactOnMobile && percent > 0 ? (
                <>
                    <span className="retail-saving-amount">Save {saved}</span>
                    <span className="retail-saving-percent" dir="ltr">
                        −{percent}%<span className="sr-only"> off</span>
                    </span>
                </>
            ) : <>Save {saved}</>}
        </span>
    );
}

export function OfferPrice({ variant, showSaving = true, compact = false }: { variant: Price; showSaving?: boolean; compact?: boolean }) {
    const { price, currency, compareAt } = variant;
    const currentPrice = formatMoney(price, undefined, currency);
    const regularPrice = compareAt != null && compareAt > price
        ? formatMoney(compareAt, undefined, currency)
        : null;
    const regularPriceParts = regularPrice?.match(/^([A-Z]{3}\s)(.+)$/u);
    return (
        <span className="retail-offer-price" aria-live="polite" aria-atomic="true">
            <strong>{compact ? currentPrice.replace(/\u00a0/g, ' ') : currentPrice}</strong>
            {regularPrice && (
                <del>
                    <span className="sr-only">Regular price </span>
                    {regularPriceParts && <span className="retail-offer-currency">{regularPriceParts[1]}</span>}
                    {regularPriceParts?.[2] ?? regularPrice}
                </del>
            )}
            {showSaving && <OfferSaving variant={variant} />}
        </span>
    );
}
