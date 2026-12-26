import { ChoiceDropdown, type Choice } from '@/components/choice-dropdown';
import { Button } from '@ui-sdk/react/button';
import { Checkbox, CheckboxIndicator } from '@ui-sdk/react/checkbox';
import { Input } from '@ui-sdk/react/input';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type PriceStatus = 'copy' | 'existing' | 'missing' | 'out_of_range';

type PriceRow = {
    variantId: number;
    productName: string;
    sku: string;
    fromRegular: string | null;
    fromOffer: string | null;
    regular: string | null;
    offer: string | null;
    offerOmitted: boolean;
    status: PriceStatus;
};

export type PriceCopyPreview = {
    sourceCurrency: string;
    targetCurrency: string;
    fingerprint: string;
    counts: Record<PriceStatus | 'offerOmitted', number>;
    rows: PriceRow[];
};

const pageSize = 8;
const skipLabels = {
    existing: 'Existing price kept',
    missing: 'No source price',
    out_of_range: 'Converted price outside range',
};

function priceFormatter(currency: string) {
    const { minimumFractionDigits, maximumFractionDigits } =
        new Intl.NumberFormat('en', {
            style: 'currency',
            currency,
        }).resolvedOptions();

    return new Intl.NumberFormat('en', {
        minimumFractionDigits,
        maximumFractionDigits,
    });
}

function PriceAmount({
    regular,
    offer,
    formatter,
}: {
    regular: string | null;
    offer: string | null;
    formatter: Intl.NumberFormat;
}) {
    return (
        <>
            {regular !== null && (
                <span className="whitespace-nowrap">
                    {formatter.format(Number(regular))}
                </span>
            )}
            {offer !== null && (
                <div className="mt-0.5 text-xs text-admin-muted">
                    Offer{' '}
                    <span className="whitespace-nowrap">
                        {formatter.format(Number(offer))}
                    </span>
                </div>
            )}
        </>
    );
}

function Preview({ preview }: { preview: PriceCopyPreview }) {
    const [page, setPage] = useState(0);
    const heading = useRef<HTMLHeadingElement>(null);
    const { counts, rows } = preview;
    const sourceFormatter = priceFormatter(preview.sourceCurrency);
    const targetFormatter = priceFormatter(preview.targetCurrency);
    const start = page * pageSize;
    const end = Math.min(start + pageSize, rows.length);
    const skipped = counts.existing + counts.missing + counts.out_of_range;

    useEffect(() => heading.current?.focus(), []);

    return (
        <section
            aria-labelledby="country-price-preview"
            className="space-y-3 border-t border-admin-line pt-4"
        >
            <div>
                <h3
                    id="country-price-preview"
                    ref={heading}
                    tabIndex={-1}
                    className="text-sm font-semibold"
                >
                    Price preview
                </h3>
                <p role="status" className="mt-1 text-sm text-admin-muted">
                    {counts.copy} ready to copy
                    {skipped > 0 && ', ' + skipped + ' skipped'}
                </p>
                {counts.offerOmitted > 0 && (
                    <p className="mt-1 text-xs text-admin-muted">
                        {counts.offerOmitted === 1
                            ? '1 offer will be left blank because of rounding.'
                            : counts.offerOmitted +
                              ' offers will be left blank because of rounding.'}
                    </p>
                )}
            </div>
            {rows.length > 0 ? (
                <table className="w-full border-collapse text-left text-xs tabular-nums">
                    <caption className="sr-only">
                        Prices by SKU and source market
                    </caption>
                    <thead className="border-b border-admin-line text-admin-muted">
                        <tr>
                            <th
                                scope="col"
                                className="w-[40%] py-2 pr-2 font-medium"
                            >
                                SKU
                            </th>
                            <th
                                scope="col"
                                className="w-[30%] py-2 pr-2 font-medium"
                            >
                                Source price
                                <span className="block" translate="no">
                                    {preview.sourceCurrency}
                                </span>
                            </th>
                            <th
                                scope="col"
                                className="w-[30%] py-2 font-medium"
                            >
                                New price
                                <span className="block" translate="no">
                                    {preview.targetCurrency}
                                </span>
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-admin-line">
                        {rows.slice(start, end).map((row) => (
                            <tr key={row.variantId}>
                                <th
                                    scope="row"
                                    className="py-2.5 pr-2 align-top font-normal wrap-anywhere"
                                >
                                    <span className="block font-medium">
                                        {row.sku}
                                    </span>
                                    <span className="mt-0.5 block text-admin-muted">
                                        {row.productName}
                                    </span>
                                </th>
                                <td className="py-2.5 pr-2 align-top wrap-anywhere">
                                    {row.fromRegular === null ? (
                                        <span aria-label="No source price">
                                            —
                                        </span>
                                    ) : (
                                        <PriceAmount
                                            regular={row.fromRegular}
                                            offer={row.fromOffer}
                                            formatter={sourceFormatter}
                                        />
                                    )}
                                </td>
                                <td className="py-2.5 align-top wrap-anywhere">
                                    {row.status === 'copy' ? (
                                        <PriceAmount
                                            regular={row.regular}
                                            offer={row.offer}
                                            formatter={targetFormatter}
                                        />
                                    ) : (
                                        <span className="text-admin-muted">
                                            {skipLabels[row.status]}
                                        </span>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            ) : (
                <p className="text-sm text-admin-muted">
                    Add products before copying prices.
                </p>
            )}
            {rows.length > pageSize && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-admin-line pt-2">
                    <p className="text-xs text-admin-muted" role="status">
                        {start + 1}–{end} of {rows.length} SKUs
                    </p>
                    <div className="flex gap-2">
                        <Button
                            type="button"
                            className="cms-button min-h-11!"
                            disabled={page === 0}
                            onClick={() => setPage(page - 1)}
                        >
                            Previous
                        </Button>
                        <Button
                            type="button"
                            className="cms-button min-h-11!"
                            disabled={end === rows.length}
                            onClick={() => setPage(page + 1)}
                        >
                            Next
                        </Button>
                    </div>
                </div>
            )}
        </section>
    );
}

export function CountryPriceCopy({
    enabled,
    onEnabledChange,
    disabled,
    sources,
    source,
    sourceCurrency,
    currency,
    rate,
    onSourceChange,
    onRateChange,
    onPreview,
    preview,
    busy,
    errors,
    inputClass,
}: {
    enabled: boolean;
    onEnabledChange: (enabled: boolean) => void;
    disabled: boolean;
    sources: Choice[];
    source: string;
    sourceCurrency?: string;
    currency: string;
    rate: string;
    onSourceChange: (source: string) => void;
    onRateChange: (rate: string) => void;
    onPreview: () => void;
    preview: PriceCopyPreview | null;
    busy: boolean;
    errors: { source?: string; rate?: string; preview?: string };
    inputClass: string;
}) {
    if (!sources.length && !enabled) return null;

    return (
        <div className="border-t border-admin-line pt-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-sm font-medium">
                <Checkbox
                    checked={enabled}
                    onCheckedChange={(value) => onEnabledChange(value === true)}
                    disabled={disabled}
                    className="flex size-5 shrink-0 items-center justify-center rounded-md border border-admin-control bg-admin-ink/5 text-admin-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-ink aria-checked:border-admin-accent aria-checked:bg-admin-accent"
                >
                    <CheckboxIndicator>
                        <Check aria-hidden="true" className="size-3.5" />
                    </CheckboxIndicator>
                </Checkbox>
                Copy prices from an existing market
            </label>
            {enabled && (
                <div className="mt-2 space-y-4">
                    <p className="text-sm text-admin-muted">
                        Fill SKUs without a local price. The country stays
                        hidden while you review.
                    </p>
                    <div className="space-y-1.5">
                        <label
                            htmlFor="country-price-source"
                            className="block text-sm font-medium"
                        >
                            Source market
                        </label>
                        <ChoiceDropdown
                            id="country-price-source"
                            label="Source market"
                            options={sources}
                            value={source}
                            disabled={disabled}
                            onChange={onSourceChange}
                            className={inputClass}
                            aria-invalid={Boolean(errors.source)}
                            aria-describedby={
                                errors.source
                                    ? 'country-price-source-error'
                                    : undefined
                            }
                        />
                        {errors.source && (
                            <p
                                id="country-price-source-error"
                                role="alert"
                                className="text-sm text-admin-danger"
                            >
                                {errors.source}
                            </p>
                        )}
                    </div>
                    <div className="space-y-1.5">
                        <label
                            htmlFor="country-price-rate"
                            className="block text-sm font-medium"
                        >
                            Exchange rate
                        </label>
                        <p
                            id="country-price-rate-hint"
                            className="text-sm text-admin-muted"
                            translate="no"
                        >
                            {sourceCurrency && currency
                                ? '1 ' +
                                  sourceCurrency +
                                  ' = ' +
                                  (rate.trim() || '…') +
                                  ' ' +
                                  currency
                                : 'Enter the value of one unit of the source currency.'}
                        </p>
                        <Input
                            id="country-price-rate"
                            name="exchange_rate"
                            inputMode="decimal"
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={22}
                            value={rate}
                            disabled={disabled}
                            onValueChange={onRateChange}
                            className={inputClass + ' tabular-nums'}
                            aria-invalid={Boolean(errors.rate)}
                            aria-describedby={
                                'country-price-rate-hint' +
                                (errors.rate ? ' country-price-rate-error' : '')
                            }
                        />
                        {errors.rate && (
                            <p
                                id="country-price-rate-error"
                                role="alert"
                                className="text-sm text-admin-danger"
                            >
                                {errors.rate}
                            </p>
                        )}
                    </div>
                    <Button
                        type="button"
                        className="cms-button min-h-11!"
                        disabled={disabled}
                        onClick={onPreview}
                    >
                        {busy ? 'Preparing preview…' : 'Preview prices'}
                    </Button>
                    {errors.preview && (
                        <p role="alert" className="text-sm text-admin-danger">
                            {errors.preview}
                        </p>
                    )}
                    {preview && (
                        <Preview key={preview.fingerprint} preview={preview} />
                    )}
                </div>
            )}
        </div>
    );
}
