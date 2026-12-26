import { Head, Link, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Button } from '@ui-sdk/react/button';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { useWarehouseDraft } from '@/hooks/use-warehouse-draft';
import { formatMoney } from '@/lib/money';

type Country = { code: string; name: string; currency: string };
type Dates = { starts_at: string | null; ends_at: string | null };
type Code = Dates & {
    code: string;
    type: string;
    value: string;
    minimum_subtotal: string | null;
    is_active: boolean;
    status: string;
};
type Offer = Dates & {
    variant: string;
    label: string;
    regular_price: string;
    offer_price: string;
    status: string;
};
type Page<T> = { data: T[]; prev_page_url: string | null; next_page_url: string | null };
type Props = { country: Country; discounts: Page<Code>; offers: Page<Offer> };

const inputClass = 'admin-glass-input min-h-11 w-full rounded-lg px-3 text-sm';
const buttonClass = 'admin-glass-input min-h-11 rounded-lg px-4 text-sm font-semibold';
const dateDraft = { starts_at: '', ends_at: '' };
const emptyDiscount = {
    code: '',
    type: 'percent',
    value: '',
    minimum_subtotal: '',
    is_active: true,
    ...dateDraft,
};
const emptyOffer = { variant: '', offer_price: '', ...dateDraft };

function DatesFields({
    value,
    change,
}: {
    value: Dates;
    change: (key: keyof Dates, value: string) => void;
}) {
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            <label>
                Starts (UTC)
                <input
                    className={inputClass}
                    type="datetime-local"
                    value={value.starts_at ?? ''}
                    onChange={(e) => change('starts_at', e.target.value)}
                />
            </label>
            <label>
                Ends (UTC)
                <input
                    className={inputClass}
                    type="datetime-local"
                    value={value.ends_at ?? ''}
                    onChange={(e) => change('ends_at', e.target.value)}
                />
            </label>
        </div>
    );
}

function Pagination({ page }: { page: Page<unknown> }) {
    return (
        <div className="flex gap-3">
            {page.prev_page_url && (
                <Link
                    className="inline-flex min-h-11 items-center underline"
                    href={page.prev_page_url}
                    preserveScroll
                >
                    Previous
                </Link>
            )}
            {page.next_page_url && (
                <Link
                    className="inline-flex min-h-11 items-center underline"
                    href={page.next_page_url}
                    preserveScroll
                >
                    Next
                </Link>
            )}
        </div>
    );
}

function CountryOffers({ country, discounts, offers }: Props) {
    const codeForm = useForm(emptyDiscount);
    const [editingCode, setEditingCode] = useState(false);
    const offerForm = useForm(emptyOffer);
    useWarehouseDraft(codeForm.isDirty || offerForm.isDirty, codeForm.processing || offerForm.processing);
    const variantLabel = offers.data.find(
        (offer) => offer.variant === offerForm.data.variant,
    )?.label;

    return (
        <main className="cms-admin grid gap-5">
            <Head title="Offers" />
            <header className="cms-toolbar">
                <div>
                    <h1>Offers</h1>
                    <p className="mt-1 text-sm text-admin-muted">{country.name} · {country.currency}</p>
                </div>
            </header>
            <div className="grid items-start gap-5 lg:grid-cols-2">
                <section className="cms-panel grid gap-4" aria-labelledby="codes-title">
                    <h2 id="codes-title">Discount codes</h2>
                    <p className="text-sm text-admin-muted">
                        Codes apply to the current merchandise prices, including product offers.
                    </p>
                    <ul className="grid gap-1">
                        {discounts.data.map((code) => (
                            <li
                                className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b py-1"
                                key={code.code}
                            >
                                <span>
                                    <strong>{code.code}</strong> ·{' '}
                                    {code.type === 'percent'
                                        ? Number(code.value) + '%'
                                        : formatMoney(code.value, undefined, country.currency)}{' '}
                                    · {code.status}
                                </span>
                                <Button
                                    className={buttonClass}
                                    onClick={() => {
                                        setEditingCode(true);
                                        codeForm.setData({
                                            ...code,
                                            minimum_subtotal: code.minimum_subtotal ?? '',
                                            starts_at: code.starts_at ?? '',
                                            ends_at: code.ends_at ?? '',
                                        });
                                    }}
                                    aria-label={`Edit discount code ${code.code}`}
                                >
                                    Edit
                                </Button>
                            </li>
                        ))}
                    </ul>
                    <Pagination page={discounts} />
                    <form
                        className="grid gap-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            codeForm.put(`/admin/offers/${country.code}/discount`, {
                                preserveScroll: true,
                            });
                        }}
                    >
                        <label>
                            Code
                            <input
                                required
                                maxLength={32}
                                name="code"
                                readOnly={editingCode}
                                className={inputClass}
                                value={codeForm.data.code}
                                onChange={(event) => codeForm.setData('code', event.target.value)}
                            />
                        </label>
                        <ChoiceDropdown
                            label="Discount type"
                            className={inputClass}
                            searchable={false}
                            value={codeForm.data.type}
                            onChange={(value) => codeForm.setData('type', value)}
                            options={[
                                { value: 'percent', label: 'Percentage' },
                                { value: 'fixed', label: `Fixed amount (${country.currency})` },
                            ]}
                        />
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label>
                                Discount value
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    required
                                    className={inputClass}
                                    value={codeForm.data.value}
                                    onChange={(event) =>
                                        codeForm.setData('value', event.target.value)
                                    }
                                />
                            </label>
                            <label>
                                Minimum subtotal
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className={inputClass}
                                    value={codeForm.data.minimum_subtotal}
                                    onChange={(event) =>
                                        codeForm.setData('minimum_subtotal', event.target.value)
                                    }
                                />
                            </label>
                        </div>
                        <DatesFields
                            value={codeForm.data}
                            change={(key, value) => codeForm.setData(key, value)}
                        />
                        <label className="flex min-h-11 items-center gap-2">
                            <input
                                type="checkbox"
                                checked={codeForm.data.is_active}
                                onChange={(event) =>
                                    codeForm.setData('is_active', event.target.checked)
                                }
                            />{' '}
                            Enable code
                        </label>
                        {Object.values(codeForm.errors).map((error, i) => (
                            <p className="text-admin-danger" role="alert" key={i}>
                                {error}
                            </p>
                        ))}
                        <div className="flex flex-wrap gap-2">
                            <Button
                                type="submit"
                                className={buttonClass}
                                disabled={codeForm.processing}
                            >
                                Save discount code
                            </Button>
                            <Button
                                className={buttonClass}
                                onClick={() => {
                                    setEditingCode(false);
                                    codeForm.resetAndClearErrors();
                                }}
                            >
                                Clear form
                            </Button>
                        </div>
                    </form>
                </section>
                <section className="cms-panel grid gap-4" aria-labelledby="offers-title">
                    <h2 id="offers-title">Product offers</h2>
                    <p className="text-sm text-admin-muted">
                        Choose a priced variant. Leave the offer price blank to end its offer.
                    </p>
                    <ul className="grid gap-1">
                        {offers.data.map((offer) => (
                            <li
                                className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b py-1"
                                key={offer.variant}
                            >
                                <span>
                                    <strong>{offer.label}</strong>
                                    <br />
                                    {formatMoney(
                                        offer.offer_price,
                                        undefined,
                                        country.currency,
                                    )} ·{' '}
                                    {offer.status}
                                </span>
                                <Button
                                    className={buttonClass}
                                    aria-label={`Edit offer for ${offer.label}`}
                                    onClick={() =>
                                        offerForm.setData({
                                            variant: offer.variant,
                                            offer_price: offer.offer_price,
                                            starts_at: offer.starts_at ?? '',
                                            ends_at: offer.ends_at ?? '',
                                        })
                                    }
                                >
                                    Edit
                                </Button>
                            </li>
                        ))}
                    </ul>
                    <Pagination page={offers} />
                    <form
                        className="grid gap-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            offerForm.put(`/admin/offers/${country.code}/product`, {
                                preserveScroll: true,
                            });
                        }}
                    >
                        <ChoiceDropdown
                            label="Product variant"
                            className={inputClass}
                            value={offerForm.data.variant}
                            selectedLabel={variantLabel}
                            onChange={(value) => offerForm.setData('variant', value)}
                            source="/admin/options/offer-variants"
                            required
                        />
                        <label>
                            Offer price ({country.currency})
                            <input
                                type="number"
                                min="0"
                                step="0.001"
                                className={inputClass}
                                value={offerForm.data.offer_price}
                                onChange={(event) =>
                                    offerForm.setData('offer_price', event.target.value)
                                }
                            />
                        </label>
                        <DatesFields
                            value={offerForm.data}
                            change={(key, value) => offerForm.setData(key, value)}
                        />
                        {Object.values(offerForm.errors).map((error, i) => (
                            <p className="text-admin-danger" role="alert" key={i}>
                                {error}
                            </p>
                        ))}
                        <Button
                            type="submit"
                            className={buttonClass}
                            disabled={offerForm.processing || !offerForm.data.variant}
                        >
                            Save product offer
                        </Button>
                    </form>
                </section>
            </div>
        </main>
    );
}
export default function Offers(props: Props) {
    return <CountryOffers key={props.country.code} {...props} />;
}
