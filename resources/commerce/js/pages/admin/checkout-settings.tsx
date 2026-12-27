import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { useRef, type FormEvent, type ReactNode } from 'react';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { useWarehouseDraft } from '@/hooks/use-warehouse-draft';

type Country = { code: string; name: string; currency: string };
type Props = {
    country: Country;
    configured: boolean;
    provider: string | null;
    sandbox: boolean;
    settings: {
        online_payment_enabled: boolean;
        cash_on_delivery_enabled: boolean;
    };
};

const inputClass = 'admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm';
const statusOptions = [
    { value: 'enabled', label: 'Enabled' },
    { value: 'paused', label: 'Paused' },
];
function Field({
    id,
    label,
    error,
    children,
}: {
    id: string;
    label: string;
    error?: string;
    children: ReactNode;
}) {
    return (
        <div className="min-w-0 space-y-1.5">
            <label
                htmlFor={id}
                className="block text-sm font-medium text-admin-ink"
            >
                {label}
            </label>
            {children}
            {error && (
                <p
                    id={id + '-error'}
                    role="alert"
                    className="text-sm text-admin-danger"
                >
                    {error}
                </p>
            )}
        </div>
    );
}

function errorAttrs(id: string, error?: string) {
    return error
        ? { 'aria-invalid': true, 'aria-describedby': id + '-error' }
        : {};
}

export default function CheckoutSettings(props: Props) {
    return <CountryCheckoutSettings key={props.country.code} {...props} />;
}

function CountryCheckoutSettings({
    country,
    settings,
    configured,
    provider,
    sandbox,
}: Props) {
    const element = useRef<HTMLFormElement>(null);
    const form = useForm(settings);
    const errors: Record<string, string | undefined> = form.errors;
    useWarehouseDraft(form.isDirty, form.processing);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.put('/admin/checkout-settings/' + country.code, {
            preserveScroll: true,
            onSuccess: () => form.setDefaults(),
            onError: () =>
                requestAnimationFrame(() =>
                    element.current
                        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
                        ?.focus(),
                ),
        });
    }

    return (
        <div className="cms-admin mx-auto w-full max-w-4xl">
            <Head title="Checkout settings" />
            <header className="cms-toolbar">
                <div>
                    <h1>Checkout settings</h1>
                    <p className="mt-1 text-sm text-admin-muted">{country.name} · {country.currency}</p>
                </div>
            </header>
            <form ref={element} onSubmit={submit} className="grid gap-4">
                <section
                    className="cms-panel space-y-4"
                    aria-labelledby="checkout-methods"
                >
                    <h2 id="checkout-methods">Payment methods</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {(
                            [
                                ['online_payment_enabled', 'Online payment'],
                                [
                                    'cash_on_delivery_enabled',
                                    'Cash on delivery',
                                ],
                            ] as const
                        ).map(([name, label]) => (
                            <Field
                                key={name}
                                id={name}
                                label={label}
                                error={errors[name]}
                            >
                                <ChoiceDropdown
                                    id={name}
                                    label={label}
                                    className={inputClass}
                                    options={statusOptions}
                                    searchable={false}
                                    value={
                                        form.data[name] ? 'enabled' : 'paused'
                                    }
                                    disabled={form.processing}
                                    onChange={(value) =>
                                        form.setData(name, value === 'enabled')
                                    }
                                    {...errorAttrs(name, errors[name])}
                                />
                            </Field>
                        ))}
                    </div>
                    <p className="text-sm text-admin-muted">
                        {configured
                            ? sandbox
                                ? `${provider} is configured in test mode.`
                                : `${provider} is configured for this country.`
                            : 'Configure a payment provider for this country to offer online payment.'}
                    </p>
                </section>
                <Link href="/admin/offers"
                    className="inline-flex min-h-11 items-center justify-self-start underline">
                    Manage discount codes and product offers
                </Link>
                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        type="submit"
                        disabled={form.processing}
                        className="cms-primary min-h-11 enabled:hover:brightness-95"
                    >
                        {form.processing ? 'Saving…' : 'Save checkout settings'}
                    </Button>
                    <p role="status" className="text-sm text-admin-ink">
                        {form.recentlySuccessful && !form.isDirty
                            ? 'Checkout settings saved.'
                            : ''}
                    </p>
                </div>
            </form>
        </div>
    );
}
