import { Head, Link, useForm, useHttp } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import {
    useEffect,
    useRef,
    useState,
    type FormEvent,
    type ReactNode,
} from 'react';
import { ChoiceDropdown, type Choice } from '@/components/choice-dropdown';
import { ArabicField } from '@/components/admin/arabic-field';
import {
    CountryPriceCopy,
    type PriceCopyPreview,
} from '@/components/admin/country-price-copy';

type Country = {
    code: string;
    name: string;
    name_ar: string | null;
    currency: string;
    active: boolean;
    hasPrices: boolean;
    warehouse: string | null;
};

const path = '/admin/countries';
const emptyCopy = { source_country: '', rate: '', fingerprint: '' };
type PreviewInput = {
    code: string;
    currency_code: string;
    source_country: string;
    rate: string;
};
const inputClass = 'admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm';
const availabilityOptions: Choice[] = [
    { value: '1', label: 'Available' },
    { value: '0', label: 'Hidden' },
];

function FormField({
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
                    id={`${id}-error`}
                    role="alert"
                    className="text-sm text-admin-danger"
                >
                    {error}
                </p>
            )}
        </div>
    );
}

function errorAttributes(id: string, error?: string) {
    return error
        ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` }
        : {};
}

function CountryEditor({
    country,
    countries,
    countryOptions,
    currencyOptions,
}: {
    country?: Country;
    countries: Country[];
    countryOptions: Choice[];
    currencyOptions: Choice[];
}) {
    const form = useForm({
        code: country?.code ?? '',
        name_ar: country?.name_ar ?? '',
        currency_code: country?.currency ?? '',
        warehouse_name: country?.warehouse ?? '',
        is_active: country?.active ?? false,
        price_copy: emptyCopy,
    });
    const { data, errors, processing, isDirty, setData } = form;
    const canCopyPrices = !country?.active;
    const [copyEnabled, setCopyEnabled] = useState(false);
    const [preview, setPreview] = useState<PriceCopyPreview | null>(null);
    const [previewFailed, setPreviewFailed] = useState(false);
    const previewRequest = useHttp<PreviewInput, PriceCopyPreview>();
    const busy = processing || previewRequest.processing;
    const sources = countries.filter(
        (item) => item.hasPrices && item.code !== data.code,
    );
    const selectedSource = sources.find(
        (item) => item.code === data.price_copy.source_country,
    );
    const formElement = useRef<HTMLFormElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const editing = Boolean(country);

    useEffect(() => {
        if (!editing) return;

        const frame = requestAnimationFrame(() => heading.current?.focus());
        return () => cancelAnimationFrame(frame);
    }, [editing]);

    useEffect(() => {
        if (!processing && Object.keys(errors).length) {
            formElement.current
                ?.querySelector<HTMLElement>('[aria-invalid="true"]')
                ?.focus();
        }
    }, [errors, processing]);

    useEffect(() => {
        if (!isDirty || processing) return;

        function warnBeforeLeaving(event: BeforeUnloadEvent) {
            event.preventDefault();
        }

        window.addEventListener('beforeunload', warnBeforeLeaving);
        return () =>
            window.removeEventListener('beforeunload', warnBeforeLeaving);
    }, [isDirty, processing]);

    function resetPreview() {
        setPreview(null);
        setPreviewFailed(false);
        previewRequest.clearErrors();
        form.clearErrors(
            'price_copy.source_country',
            'price_copy.rate',
            'price_copy.fingerprint',
        );
    }

    function previewPrices() {
        resetPreview();
        const { code, currency_code, price_copy: copy } = data;
        previewRequest.transform(() => ({
            code,
            currency_code,
            source_country: copy.source_country,
            rate: copy.rate.trim(),
        }));
        void previewRequest
            .post(path + '/price-copy/preview', {
                onSuccess: setPreview,
                onError: (previewErrors) => {
                    if (previewErrors.code || previewErrors.currency_code) {
                        form.setError({
                            ...(previewErrors.code
                                ? { code: previewErrors.code }
                                : {}),
                            ...(previewErrors.currency_code
                                ? { currency_code: previewErrors.currency_code }
                                : {}),
                        });
                    }
                    requestAnimationFrame(() =>
                        formElement.current
                            ?.querySelector<HTMLElement>(
                                '[aria-invalid="true"]',
                            )
                            ?.focus(),
                    );
                },
                onHttpException: () => {
                    setPreviewFailed(true);
                    return false;
                },
                onNetworkError: () => {
                    setPreviewFailed(true);
                    return false;
                },
            })
            .catch(() => {});
    }

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;

        if (copyEnabled && (!preview || preview.counts.copy === 0)) {
            form.setError(
                'price_copy.fingerprint',
                preview
                    ? 'Choose a source and rate with prices to copy.'
                    : 'Preview prices before saving.',
            );
            return;
        }

        form.transform(({ price_copy, ...fields }) =>
            copyEnabled && preview
                ? {
                      ...fields,
                      price_copy: {
                          ...price_copy,
                          rate: price_copy.rate.trim(),
                          fingerprint: preview.fingerprint,
                      },
                  }
                : fields,
        );

        const options = {
            preserveScroll: true,
            onError: (saveErrors: Record<string, unknown>) => {
                if (saveErrors['price_copy.fingerprint']) setPreview(null);
            },
            onSuccess: () => {
                setCopyEnabled(false);
                resetPreview();
                if (!country) form.reset();
                else setData('price_copy', emptyCopy);
            },
        };
        if (country) form.put(path + '/' + country.code, options);
        else form.post(path, options);
    }

    return (
        <section className="cms-panel min-w-0" aria-labelledby="country-editor">
            <h2
                ref={heading}
                id="country-editor"
                tabIndex={-1}
                className="scroll-mt-6 break-words focus-visible:outline focus-visible:outline-2"
            >
                {country ? `Edit ${country.name}` : 'Add a country'}
            </h2>
            <form
                ref={formElement}
                id="country-form"
                onSubmit={save}
                className="space-y-4"
                aria-label="Country and warehouse settings"
            >
                {!country && (
                    <FormField
                        id="country-code"
                        label="Country"
                        error={errors.code}
                    >
                        <ChoiceDropdown
                            id="country-code"
                            label="Country"
                            options={countryOptions}
                            value={data.code}
                            disabled={busy}
                            onChange={(value) => {
                                resetPreview();
                                setData({
                                    ...data,
                                    code: value,
                                    price_copy:
                                        value === data.price_copy.source_country
                                            ? emptyCopy
                                            : data.price_copy,
                                });
                            }}
                            className={inputClass}
                            {...errorAttributes('country-code', errors.code)}
                        />
                    </FormField>
                )}
                <FormField
                    id="country-currency"
                    label="Currency"
                    error={errors.currency_code}
                >
                    <ChoiceDropdown
                        id="country-currency"
                        label="Currency"
                        options={currencyOptions}
                        value={data.currency_code}
                        disabled={busy}
                        onChange={(value) => {
                            resetPreview();
                            setData({
                                ...data,
                                currency_code: value,
                                price_copy: { ...data.price_copy, rate: '' },
                            });
                        }}
                        className={inputClass}
                        {...errorAttributes(
                            'country-currency',
                            errors.currency_code,
                        )}
                    />
                </FormField>
                <ArabicField
                    label="Country name"
                    value={data.name_ar}
                    onChange={(value) => setData('name_ar', value)}
                    error={errors.name_ar}
                    maxLength={120}
                />
                <FormField
                    id="warehouse-name"
                    label="Warehouse name"
                    error={errors.warehouse_name}
                >
                    <Input
                        id="warehouse-name"
                        name="warehouse_name"
                        value={data.warehouse_name}
                        onValueChange={(value) =>
                            setData('warehouse_name', value)
                        }
                        autoComplete="off"
                        maxLength={120}
                        className={inputClass}
                        {...errorAttributes(
                            'warehouse-name',
                            errors.warehouse_name,
                        )}
                    />
                </FormField>
                {editing && (
                    <FormField
                        id="country-availability"
                        label="Storefront availability"
                        error={errors.is_active}
                    >
                        <ChoiceDropdown
                            id="country-availability"
                            label="Storefront availability"
                            options={availabilityOptions}
                            searchable={false}
                            disabled={copyEnabled || busy}
                            value={data.is_active ? '1' : '0'}
                            onChange={(value) =>
                                setData('is_active', value === '1')
                            }
                            className={inputClass}
                            {...errorAttributes(
                                'country-availability',
                                errors.is_active,
                            )}
                        />
                    </FormField>
                )}
                {canCopyPrices && (
                    <CountryPriceCopy
                        enabled={copyEnabled}
                        onEnabledChange={(enabled) => {
                            setCopyEnabled(enabled);
                            resetPreview();
                            setData({
                                ...data,
                                is_active: enabled ? false : data.is_active,
                                price_copy: emptyCopy,
                            });
                        }}
                        disabled={busy}
                        sources={sources.map((item) => ({
                            value: item.code,
                            label: item.name + ' (' + item.currency + ')',
                        }))}
                        source={data.price_copy.source_country}
                        sourceCurrency={selectedSource?.currency}
                        currency={data.currency_code}
                        rate={data.price_copy.rate}
                        onSourceChange={(value) => {
                            resetPreview();
                            setData('price_copy', {
                                ...emptyCopy,
                                source_country: value,
                            });
                        }}
                        onRateChange={(value) => {
                            resetPreview();
                            setData('price_copy.rate', value);
                        }}
                        onPreview={previewPrices}
                        preview={preview}
                        busy={previewRequest.processing}
                        errors={{
                            source:
                                previewRequest.errors.source_country ??
                                errors['price_copy.source_country'],
                            rate:
                                previewRequest.errors.rate ??
                                errors['price_copy.rate'],
                            preview: previewFailed
                                ? 'Couldn’t load the preview. Try again.'
                                : errors['price_copy.fingerprint'],
                        }}
                        inputClass={inputClass}
                    />
                )}
                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        type="submit"
                        disabled={
                            busy || (!country && countryOptions.length === 0)
                        }
                        className="cms-primary min-h-11!"
                    >
                        {processing
                            ? 'Saving…'
                            : country
                              ? copyEnabled
                                  ? 'Save and copy prices'
                                  : 'Save changes'
                              : copyEnabled
                                ? 'Add country and copy prices'
                                : 'Add country'}
                    </Button>
                    {country && (
                        <Link
                            href={path}
                            preserveScroll
                            className="cms-button min-h-11!"
                        >
                            {isDirty ? 'Discard changes' : 'Cancel'}
                        </Link>
                    )}
                </div>
            </form>
        </section>
    );
}

export default function Countries({
    countries,
    editingCode,
    countryOptions,
    currencyOptions,
}: {
    countries: Country[];
    editingCode: string | null;
    countryOptions: Choice[];
    currencyOptions: Choice[];
}) {
    const editing = countries.find((country) => country.code === editingCode);

    return (
        <div className="cms-admin mx-auto w-full max-w-6xl">
            <Head title="Countries & warehouses" />
            <header className="cms-toolbar">
                <h1>Countries &amp; warehouses</h1>
            </header>
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
                <section
                    className="cms-panel min-w-0"
                    aria-labelledby="configured-countries"
                >
                    <h2 id="configured-countries">Configured countries</h2>
                    {countries.length ? (
                        <ul className="divide-y divide-admin-ink/10">
                            {countries.map((country) => (
                                <li
                                    key={country.code}
                                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
                                >
                                    <div className="min-w-0">
                                        <h3 className="break-words text-sm font-medium text-admin-ink">
                                            {country.name}
                                        </h3>
                                        <p className="mt-1 break-words text-sm text-admin-muted">
                                            {country.warehouse ??
                                                'Warehouse missing'}
                                        </p>
                                    </div>
                                    <div className="row-start-2 flex items-center gap-3 text-sm sm:row-auto">
                                        <span
                                            translate="no"
                                            className="font-medium text-admin-ink"
                                        >
                                            {country.currency}
                                        </span>
                                        <span className="text-admin-muted">
                                            {country.active
                                                ? 'Available'
                                                : 'Hidden'}
                                        </span>
                                    </div>
                                    <Link
                                        href={`${path}?country=${country.code}`}
                                        preserveScroll
                                        className="cms-button col-start-2 row-span-2 row-start-1 min-h-11! sm:col-start-auto sm:row-span-1 sm:row-start-auto"
                                        aria-label={`Edit ${country.name}`}
                                    >
                                        Edit
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-sm text-admin-muted">
                            Add a country and its warehouse to get started.
                        </p>
                    )}
                </section>
                <CountryEditor
                    key={editing?.code ?? 'new'}
                    country={editing}
                    countries={countries}
                    countryOptions={countryOptions}
                    currencyOptions={currencyOptions}
                />
            </div>
        </div>
    );
}
