import { Input, InputGroup } from '@ui-sdk/react/input';
import { useId } from 'react';

export type PricingCountry = { code: string; name: string; currency: string };

const priceFields = [
    ['regular_price', 'Regular price'],
    ['offer_price', 'Offer price'],
] as const;

type PriceField = (typeof priceFields)[number][0];
type PriceAmounts = Record<PriceField, string>;
type SavedPrice = {
    country_code: string;
    regular_price: string;
    offer_price: string | null;
};

export type VariantCountryPricing = {
    market_prices?: SavedPrice[];
    priceEdits?: Record<string, PriceAmounts>;
};

export function displayPrice(value: string | null | undefined) {
    return value?.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') ?? '';
}

export function changedCountryPrices(
    countries: PricingCountry[],
    edits: VariantCountryPricing['priceEdits'],
) {
    return Object.fromEntries(
        countries
            .filter(({ code }) => edits?.[code] !== undefined)
            .map(({ code, currency }) => [code, { ...edits?.[code], currency }]),
    );
}

export function CurrencyPriceInput({
    label,
    context,
    currency,
    name,
    value,
    defaultValue,
    onChange,
    error,
    disabled,
}: {
    label: string;
    context: string;
    currency: string;
    name: string;
    value?: string;
    defaultValue?: string;
    onChange?: (amount: string) => void;
    error?: string;
    disabled?: boolean;
}) {
    const id = useId();
    return (
        <div className="min-w-0 space-y-1.5">
            <label htmlFor={id} className="block text-[13px] font-medium text-admin-ink">
                {label}
                <span className="sr-only">
                    {' '}
                    for {context} ({currency})
                </span>
            </label>
            <InputGroup className="relative block">
                <span
                    aria-hidden="true"
                    translate="no"
                    className="absolute inset-y-0 start-3 flex items-center text-xs font-semibold text-admin-muted"
                >
                    {currency}
                </span>
                <Input
                    id={id}
                    name={name}
                    inputMode="decimal"
                    autoComplete="off"
                    value={value}
                    defaultValue={defaultValue}
                    onValueChange={onChange}
                    disabled={disabled}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${id}-error` : undefined}
                    className="admin-glass-input min-h-11 w-full rounded-xl pe-3 ps-13 text-base tabular-nums aria-invalid:border-admin-danger sm:text-sm"
                />
            </InputGroup>
            {error && (
                <p id={`${id}-error`} role="alert" className="text-sm text-admin-danger">
                    {error}
                </p>
            )}
        </div>
    );
}

export function CountryPriceFields({
    countries,
    variant,
    onChange,
    namePrefix = 'market_prices',
    errors,
    errorPrefix = 'market_prices',
    disabled,
}: {
    countries: PricingCountry[];
    variant?: VariantCountryPricing;
    onChange?: (code: string, amounts: PriceAmounts) => void;
    namePrefix?: string;
    errors: Record<string, string | undefined>;
    errorPrefix?: string;
    disabled?: boolean;
}) {
    return (
        <fieldset className="min-w-0 rounded-xl border border-admin-line">
            <legend className="ms-3 px-1 text-sm font-semibold text-admin-ink">
                Country prices
            </legend>
            {countries.length === 0 && (
                <p className="px-3 pt-1 pb-3 text-sm text-admin-muted">
                    Add a shopping country to set prices.
                </p>
            )}
            {countries.length > 0 && (
                <p className="px-3 pt-1 pb-2 text-xs text-admin-muted">
                    Leave both prices blank to keep this variant unavailable in that country.
                </p>
            )}
            {errors[errorPrefix] && (
                <p role="alert" className="px-3 pt-1 text-sm text-admin-danger">
                    {errors[errorPrefix]}
                </p>
            )}
            <div className="divide-y divide-admin-line px-3">
                {countries.map(({ code, name, currency }) => {
                    const saved = variant?.market_prices?.find(
                        (price) => price.country_code === code,
                    );
                    const amounts = variant?.priceEdits?.[code] ?? {
                        regular_price: displayPrice(saved?.regular_price),
                        offer_price: displayPrice(saved?.offer_price),
                    };
                    const names = `${namePrefix}[${code}]`;
                    const errorPath = `${errorPrefix}.${code}`;

                    return (
                        <div
                            key={code}
                            className="grid min-w-0 gap-2 py-2.5 first:pt-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:items-center"
                        >
                            <div className="text-[13px] font-semibold text-admin-ink">{name}</div>
                            {!onChange && (
                                <input type="hidden" name={`${names}[currency]`} value={currency} />
                            )}
                            <div className="grid gap-2 min-[360px]:grid-cols-2 sm:gap-3">
                                {priceFields.map(([field, label]) => (
                                    <CurrencyPriceInput
                                        key={field}
                                        label={label}
                                        context={name}
                                        currency={currency}
                                        name={`${names}[${field}]`}
                                        value={onChange ? amounts[field] : undefined}
                                        defaultValue={onChange ? undefined : amounts[field]}
                                        onChange={
                                            onChange &&
                                            ((amount) =>
                                                onChange(code, { ...amounts, [field]: amount }))
                                        }
                                        error={
                                            errors[`${errorPath}.${field}`] ??
                                            (field === 'regular_price'
                                                ? errors[`${errorPath}.currency`]
                                                : undefined)
                                        }
                                        disabled={disabled}
                                    />
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </fieldset>
    );
}
