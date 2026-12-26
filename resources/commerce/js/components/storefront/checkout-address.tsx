import { useForm } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, type FormEvent } from 'react';
import { ChoiceDropdown } from '@/components/choice-dropdown';

export type CheckoutAddress = {
    id: number;
    recipient_name: string | null;
    phone: string | null;
    phoneError: string | null;
    city: string;
    country_code: string;
    country_name: string;
    address_line: string | null;
    state: string | null;
    pincode: string | null;
    deliveryIssue: string | null;
    delivery_area: string | null;
    delivery_area_key: string | null;
    zone_number: string | null;
    street_number: string | null;
    building_number: string | null;
    unit: string | null;
    landmark: string | null;
    address_type: string;
    complete: boolean;
};

type Customer = { name: string; phone: string | null };

const qatarFields = [
    {
        name: 'city',
        label: 'Municipality or city',
        autoComplete: 'shipping address-level2',
        maxLength: 100,
        wide: true,
    },
    {
        name: 'zone_number',
        label: 'Zone number',
        autoComplete: 'off',
        maxLength: 10,
        numeric: true,
    },
    {
        name: 'street_number',
        label: 'Street number',
        autoComplete: 'off',
        maxLength: 10,
        numeric: true,
    },
    {
        name: 'building_number',
        label: 'Building number',
        autoComplete: 'off',
        maxLength: 10,
        numeric: true,
    },
    {
        name: 'unit',
        label: 'Unit or flat (optional)',
        autoComplete: 'shipping address-line2',
        maxLength: 50,
        optional: true,
    },
    {
        name: 'landmark',
        label: 'Nearest landmark (optional)',
        autoComplete: 'off',
        maxLength: 120,
        optional: true,
    },
] as const;

const internationalFields = [
    {
        name: 'address_line',
        label: 'Street address',
        autoComplete: 'shipping address-line1',
        maxLength: 200,
        wide: true,
    },
    {
        name: 'city',
        label: 'City or locality',
        autoComplete: 'shipping address-level2',
        maxLength: 100,
    },
    {
        name: 'state',
        label: 'State or province (optional)',
        autoComplete: 'shipping address-level1',
        maxLength: 100,
        optional: true,
    },
    qatarFields[4],
    qatarFields[5],
] as const;

const contactFields = [
    {
        name: 'recipient_name',
        label: 'Full name',
        autoComplete: 'shipping name',
        maxLength: 150,
    },
    {
        name: 'phone',
        label: 'Mobile number',
        autoComplete: 'shipping tel',
        maxLength: 32,
        tel: true,
    },
] as const;

export function CheckoutAddressForm({
    address,
    customer,
    addressTypes,
    orderNumber,
    countries,
    deliveryAreas,
    onBack,
    onSave,
}: {
    address?: CheckoutAddress;
    customer: Customer;
    addressTypes: string[];
    orderNumber: string;
    countries: { value: string; label: string }[];
    deliveryAreas: { value: string; label: string }[];
    onBack?: () => void;
    onSave: () => void;
}) {
    const element = useRef<HTMLFormElement>(null);
    const fixedCountry = countries.length === 1 ? countries[0] : undefined;
    const form = useForm({
        order_number: orderNumber,
        recipient_name: address?.recipient_name ?? customer.name,
        phone: address?.phone ?? customer.phone ?? '',
        city: address?.city ?? '',
        country_code:
            fixedCountry?.value ??
            address?.country_code ??
            countries.find((country) => country.value === 'QA')?.value ??
            countries[0]?.value ??
            'QA',
        address_line: address?.address_line ?? '',
        state: address?.state ?? '',
        delivery_area_key: deliveryAreas.some(
            (option) => option.value === address?.delivery_area_key,
        )
            ? (address?.delivery_area_key ?? '')
            : '',
        pincode: address?.pincode ?? '',
        zone_number: address?.zone_number ?? '',
        street_number: address?.street_number ?? '',
        building_number: address?.building_number ?? '',
        unit: address?.unit ?? '',
        landmark: address?.landmark ?? '',
        address_type: address?.address_type ?? addressTypes[0],
    });
    const errors: Record<string, string | undefined> = form.errors;
    const inQatar = form.data.country_code === 'QA';
    const addressFields = inQatar
        ? qatarFields
        : ([
              ...internationalFields,
              {
                  name: 'pincode',
                  label: 'Postal code (optional)',
                  autoComplete: 'shipping postal-code',
                  maxLength: 20,
                  optional: true,
              },
          ] as const);

    useEffect(() => {
        element.current
            ?.querySelector<HTMLElement>('h2')
            ?.focus({ preventScroll: true });
    }, []);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (form.processing) return;
        form.submit(
            address ? 'put' : 'post',
            address ? `/checkout/address/${address.id}` : '/checkout/address',
            {
                onSuccess: onSave,
                onError: () =>
                    requestAnimationFrame(() =>
                        element.current
                            ?.querySelector<HTMLElement>(
                                '[aria-invalid="true"]',
                            )
                            ?.focus(),
                    ),
            },
        );
    }

    return (
        <form ref={element} onSubmit={submit} className="checkout-panel">
            {onBack && (
                <button
                    className="checkout-text-action"
                    type="button"
                    onClick={onBack}
                >
                    <ArrowLeft aria-hidden="true" /> Back to delivery
                </button>
            )}
            <h2 id="checkout-stage-title" tabIndex={-1}>
                {address ? 'Edit delivery address' : 'Add a delivery address'}
            </h2>
            <div className="checkout-address-fields">
                {(
                    [
                        ['Address info', addressFields],
                        ['Contact info', contactFields],
                    ] as const
                ).map(([label, fields]) => (
                    <fieldset key={label} disabled={form.processing}>
                        <legend>{label}</legend>
                        <div className="checkout-field-grid">
                            {label === 'Address info' && (
                                <div className="checkout-field checkout-field-wide">
                                    {fixedCountry ? (
                                        <p>
                                            Country{' '}
                                            <strong>
                                                {fixedCountry.label}
                                            </strong>
                                        </p>
                                    ) : (
                                        <>
                                            <label htmlFor="checkout-country">
                                                Country
                                            </label>
                                            <ChoiceDropdown
                                                id="checkout-country"
                                                label="Country"
                                                className="checkout-choice"
                                                popupClassName="checkout-choice-popup"
                                                options={countries}
                                                selectedLabel={
                                                    address?.country_name
                                                }
                                                value={form.data.country_code}
                                                disabled={form.processing}
                                                aria-invalid={
                                                    !!errors.country_code
                                                }
                                                aria-describedby={
                                                    errors.country_code
                                                        ? 'checkout-country-error'
                                                        : undefined
                                                }
                                                onChange={(value) =>
                                                    form.setData(
                                                        'country_code',
                                                        value,
                                                    )
                                                }
                                            />
                                        </>
                                    )}
                                    {errors.country_code && (
                                        <p
                                            className="checkout-error"
                                            id="checkout-country-error"
                                        >
                                            {errors.country_code}
                                        </p>
                                    )}
                                </div>
                            )}
                            {label === 'Address info' &&
                                !inQatar &&
                                deliveryAreas.length > 0 && (
                                    <div className="checkout-field checkout-field-wide">
                                        <label htmlFor="checkout-delivery-area">
                                            Delivery area
                                        </label>
                                        <ChoiceDropdown
                                            id="checkout-delivery-area"
                                            label="Delivery area"
                                            className="checkout-choice"
                                            popupClassName="checkout-choice-popup"
                                            options={deliveryAreas}
                                            value={form.data.delivery_area_key}
                                            disabled={form.processing}
                                            required
                                            aria-invalid={
                                                !!errors.delivery_area_key
                                            }
                                            aria-describedby={
                                                errors.delivery_area_key
                                                    ? 'checkout-delivery-area-error'
                                                    : undefined
                                            }
                                            onChange={(value) =>
                                                form.setData(
                                                    'delivery_area_key',
                                                    value,
                                                )
                                            }
                                        />
                                        {errors.delivery_area_key && (
                                            <p
                                                className="checkout-error"
                                                id="checkout-delivery-area-error"
                                            >
                                                {errors.delivery_area_key}
                                            </p>
                                        )}
                                    </div>
                                )}
                            {fields.map((field) => {
                                const id = `checkout-${field.name}`;
                                const error = form.errors[field.name];
                                const phoneHint = field.name === 'phone' && form.data.country_code === 'AE';
                                return (
                                    <div
                                        key={field.name}
                                        className={`checkout-field${'wide' in field ? ' checkout-field-wide' : ''}`}
                                    >
                                        <label htmlFor={id}>
                                            {field.label}
                                        </label>
                                        <input
                                            id={id}
                                            name={field.name}
                                            type={
                                                'tel' in field ? 'tel' : 'text'
                                            }
                                            inputMode={
                                                'numeric' in field
                                                    ? 'numeric'
                                                    : undefined
                                            }
                                            pattern={
                                                'numeric' in field
                                                    ? '[0-9]+'
                                                    : undefined
                                            }
                                            autoComplete={field.autoComplete}
                                            maxLength={field.maxLength}
                                            required={
                                                !(
                                                    'optional' in field &&
                                                    field.optional
                                                )
                                            }
                                            value={form.data[field.name]}
                                            aria-invalid={!!error}
                                            aria-describedby={
                                                error
                                                    ? `${id}-error`
                                                    : phoneHint ? `${id}-hint` : undefined
                                            }
                                            onChange={(event) =>
                                                form.setData(
                                                    field.name,
                                                    event.target.value,
                                                )
                                            }
                                        />
                                        {phoneHint && !error && (
                                            <p className="checkout-muted" id={`${id}-hint`}>For example, 050 123 4567.</p>
                                        )}
                                        {error && (
                                            <p
                                                className="checkout-error"
                                                id={`${id}-error`}
                                            >
                                                {error}
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </fieldset>
                ))}
                <div className="checkout-field">
                    <label htmlFor="checkout-address-type">Address type</label>
                    <ChoiceDropdown
                        id="checkout-address-type"
                        label="Address type"
                        className="checkout-choice"
                        popupClassName="checkout-choice-popup"
                        searchable={false}
                        disabled={form.processing}
                        options={addressTypes.map((type) => ({
                            value: type,
                            label: type,
                        }))}
                        value={form.data.address_type}
                        aria-invalid={!!form.errors.address_type}
                        aria-describedby={
                            form.errors.address_type
                                ? 'checkout-address-type-error'
                                : undefined
                        }
                        onChange={(type) => form.setData('address_type', type)}
                    />
                    {form.errors.address_type && (
                        <p
                            id="checkout-address-type-error"
                            className="checkout-error"
                        >
                            {form.errors.address_type}
                        </p>
                    )}
                </div>
            </div>
            {errors.checkout && (
                <p className="checkout-error" role="alert">
                    {errors.checkout}
                </p>
            )}
            <div className="checkout-actions">
                <button
                    type="submit"
                    className="checkout-primary"
                    disabled={form.processing}
                >
                    {form.processing ? 'Saving address…' : 'Save address'}
                </button>
            </div>
        </form>
    );
}
