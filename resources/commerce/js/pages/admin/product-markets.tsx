import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { CurrencyPriceInput, displayPrice } from '@/components/admin/country-price-fields';
import { useWarehouseDraft } from '@/hooks/use-warehouse-draft';

type Country = {
    code: string;
    name: string;
    currency: string;
    active: boolean;
};
type Variant = {
    id: number;
    name: string;
    sku: string;
    active: boolean;
    regularPrice: string | null;
    offerPrice: string | null;
};
type Props = {
    product: { id: number; name: string; active: boolean };
    country: Country | null;
    active: boolean;
    variants: Variant[];
};

const inputClass = 'admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm';
const visibility = [
    { value: 'hidden', label: 'Hidden' },
    { value: 'listed', label: 'Listed' },
];

function MarketForm({
    product,
    country,
    active,
    variants,
}: Omit<Props, 'country'> & { country: Country }) {
    const base = `/admin/products/${product.id}/markets`;
    const form = useForm({
        active,
        prices: variants.map((variant) => ({
            variantId: variant.id,
            regularPrice: displayPrice(variant.regularPrice),
            offerPrice: displayPrice(variant.offerPrice),
        })),
    });
    const element = useRef<HTMLFormElement>(null);
    const errors: Record<string, string | undefined> = form.errors;
    useWarehouseDraft(form.isDirty, form.processing);

    useEffect(() => {
        if (form.processing || !Object.keys(errors).length) return;
        const frame = requestAnimationFrame(() =>
            element.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        );
        return () => cancelAnimationFrame(frame);
    }, [errors, form.processing]);

    useEffect(() => {
        if (!form.isDirty || form.processing) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [form.isDirty, form.processing]);

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.put(`${base}/${country.code}`, {
            preserveScroll: true,
            onSuccess: () => toast.success('Country pricing saved.'),
        });
    }

    return (
        <form
            ref={element}
            onSubmit={save}
            className="grid gap-4"
            aria-label="Country prices and offers"
        >
            <section className="cms-panel" aria-labelledby="country-listing-title">
                <h2 id="country-listing-title">Country listing</h2>
                <div className="max-w-sm">
                    <div className="space-y-1.5">
                        <label htmlFor="pricing-visibility" className="block text-sm font-medium">
                            Storefront visibility
                        </label>
                        <ChoiceDropdown
                            id="pricing-visibility"
                            label="Storefront visibility"
                            options={visibility}
                            value={form.data.active ? 'listed' : 'hidden'}
                            onChange={(value) => form.setData('active', value === 'listed')}
                            searchable={false}
                            disabled={form.processing}
                            className={inputClass}
                        />
                    </div>
                </div>
                <p className="text-sm text-admin-muted">
                    An active product needs at least one active SKU with a regular price to appear
                    in this country.
                </p>
                {(!product.active || !country.active) && (
                    <p className="text-sm text-admin-muted">
                        {!product.active
                            ? 'This product is hidden across the store.'
                            : 'This shopping country is currently hidden.'}
                    </p>
                )}
            </section>

            <section className="cms-panel" aria-labelledby="sku-prices-title">
                <div className="grid gap-1">
                    <h2 id="sku-prices-title">
                        SKU prices <span translate="no">({country.currency})</span>
                    </h2>
                    <p className="text-sm text-admin-muted">
                        Leave the regular price blank to keep a SKU unavailable in this country. An
                        offer must be below the regular price.
                    </p>
                </div>
                {errors.prices && (
                    <p role="alert" className="text-sm text-admin-danger">
                        {errors.prices}
                    </p>
                )}
                {variants.length ? (
                    <ul className="divide-y divide-admin-line">
                        {variants.map((variant, index) => (
                            <li
                                key={variant.id}
                                className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]"
                            >
                                <div className="min-w-0 self-center">
                                    <h3 className="break-words text-sm font-semibold">
                                        {variant.name}
                                    </h3>
                                    <p
                                        className="mt-1 break-words text-sm text-admin-muted"
                                        translate="no"
                                    >
                                        {variant.sku}
                                        {!variant.active && ' · Hidden SKU'}
                                    </p>
                                    {errors[`prices.${index}.variantId`] && (
                                        <p role="alert" className="text-sm text-admin-danger">
                                            {errors[`prices.${index}.variantId`]}
                                        </p>
                                    )}
                                </div>
                                {(['regularPrice', 'offerPrice'] as const).map((field) => {
                                    const label =
                                        field === 'regularPrice' ? 'Regular price' : 'Offer price';
                                    return (
                                        <CurrencyPriceInput
                                            key={field}
                                            label={label}
                                            context={`${variant.sku} in ${country.name}`}
                                            currency={country.currency}
                                            name={`prices[${index}][${field}]`}
                                            value={form.data.prices[index][field]}
                                            error={errors[`prices.${index}.${field}`]}
                                            disabled={form.processing}
                                            onChange={(amount) => {
                                                form.clearErrors(`prices.${index}.${field}`);
                                                if (field === 'regularPrice')
                                                    form.clearErrors(`prices.${index}.offerPrice`);
                                                form.setData(
                                                    'prices',
                                                    form.data.prices.map((row, i) =>
                                                        i === index
                                                            ? { ...row, [field]: amount }
                                                            : row,
                                                    ),
                                                );
                                            }}
                                        />
                                    );
                                })}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-admin-muted">
                        Add a variant to the product to set a price.
                    </p>
                )}
                <div className="flex justify-end">
                    <Button
                        type="submit"
                        disabled={form.processing}
                        className="cms-primary min-h-11!"
                    >
                        {form.processing ? 'Saving…' : 'Save country prices'}
                    </Button>
                </div>
            </section>
        </form>
    );
}

export default function ProductMarkets(props: Props) {
    const { country } = props;
    return (
        <div className="cms-admin mx-auto w-full max-w-5xl">
            <Head title={`Country pricing · ${props.product.name}`} />
            <header className="cms-toolbar">
                <div>
                    <h1>Country pricing</h1>
                    <p className="mt-1 text-sm text-admin-muted">{props.product.name}</p>
                    {country && <p className="text-sm text-admin-muted">{country.name} · {country.currency}</p>}
                </div>
                <Link href={`/admin/products/${props.product.id}`} className="cms-button min-h-11!">
                    Back to product
                </Link>
            </header>
            {country ? (
                <MarketForm key={country.code} {...props} country={country} />
            ) : (
                <p className="cms-panel text-sm">
                    Add a country in{' '}
                    <Link href="/admin/countries" className="cms-link">
                        Countries &amp; warehouses
                    </Link>{' '}
                    to set prices.
                </p>
            )}
        </div>
    );
}
