import type { ReactNode } from 'react';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import InputError from '@/components/input-error';
import { Input } from '@/components/ui/input';
import { CountryPhoneField, phoneForCountry, type MobilePlan } from './country-phone-field';

type Choice = { value: string; label: string };
export type DeliveryCountry = Choice & MobilePlan & {
    areas: Choice[];
    emirates: string[];
    municipalities: string[];
};
export type DeliveryDraft = {
    country_code: string;
    phone: string;
    city: string;
    delivery_area_key: string;
    area: string;
    address_line: string;
    state: string;
    pincode: string;
    unit: string;
    landmark: string;
    zone_number: string;
    street_number: string;
    building_number: string;
    profile_consent: boolean;
    marketing_opt_in: boolean;
};

const emptyAddress = {
    city: '',
    delivery_area_key: '',
    area: '',
    address_line: '',
    state: '',
    pincode: '',
    unit: '',
    landmark: '',
    zone_number: '',
    street_number: '',
    building_number: '',
};

export function newDeliveryDraft(
    countries: DeliveryCountry[],
    preferred?: string | null,
    saved: { [K in keyof DeliveryDraft]?: DeliveryDraft[K] | null } = {},
): DeliveryDraft {
    const country = countries.find(({ value }) => value === preferred) ?? countries[0];
    const sameAddress = country?.value === preferred;
    const address = Object.fromEntries(
        Object.keys(emptyAddress).map((key) => [
            key,
            saved[key as keyof typeof emptyAddress] ?? '',
        ]),
    );
    return {
        ...emptyAddress,
        ...(sameAddress ? address : {}),
        country_code: country?.value ?? '',
        phone: saved.phone ?? '',
        city:
            !sameAddress ||
            (country?.emirates.length && !country.emirates.includes(saved.city ?? ''))
                ? ''
                : (saved.city ?? ''),
        delivery_area_key:
            sameAddress && country?.areas.some(({ value }) => value === saved.delivery_area_key)
                ? (saved.delivery_area_key ?? '')
                : '',
        profile_consent: saved.profile_consent ?? false,
        marketing_opt_in: saved.marketing_opt_in ?? false,
    };
}

type TextKey = Exclude<
    keyof DeliveryDraft,
    'profile_consent' | 'marketing_opt_in' | 'country_code' | 'delivery_area_key'
>;

export function CustomerDeliveryFields({
    data,
    countries,
    errors,
    onChange,
    countryNote,
    addressBook = false,
    recipient,
    readOnly = false,
}: {
    data: DeliveryDraft;
    countries: DeliveryCountry[];
    errors: Record<string, string | undefined>;
    onChange: (next: DeliveryDraft) => void;
    countryNote?: string;
    addressBook?: boolean;
    recipient?: ReactNode;
    readOnly?: boolean;
}) {
    const country = countries.find(({ value }) => value === data.country_code);
    const qatar = data.country_code === 'QA';
    const emirates = data.country_code === 'AE';
    const areas = country?.areas ?? [];
    const showArea = !qatar && (areas.length === 0 || data.delivery_area_key === '__standard');
    const fieldClass = addressBook ? 'meridian-form-field' : 'meridian-auth-field';
    const inputClass = addressBook ? 'meridian-form-input' : 'meridian-auth-input';
    const wideClass = addressBook ? 'meridian-address-wide' : 'meridian-auth-field-wide';

    function input(
        key: TextKey,
        label: string,
        options: {
            required?: boolean;
            wide?: boolean;
            max: number;
            autoComplete: string;
            type?: 'tel' | 'text';
            numeric?: boolean;
        },
    ) {
        const id = `delivery-${key}`;
        const error = errors[key];
        return (
            <div
                className={options.wide ? fieldClass + ' ' + wideClass : fieldClass}
            >
                <label htmlFor={id}>{label}</label>
                <Input
                    id={id}
                    name={key}
                    type={options.type ?? 'text'}
                    value={data[key]}
                    className={inputClass}
                    onChange={(event) => onChange({ ...data, [key]: event.target.value })}
                    autoComplete={options.autoComplete}
                    maxLength={options.max}
                    required={options.required}
                    readOnly={readOnly}
                    inputMode={options.numeric ? 'numeric' : undefined}
                    pattern={options.numeric ? '[0-9]+' : undefined}
                    aria-invalid={!!error}
                    aria-describedby={error ? id + '-error' : undefined}
                />
                <InputError id={id + '-error'} message={error} className={addressBook ? 'meridian-form-error' : undefined} />
            </div>
        );
    }

    function choice(
        key: 'country_code' | 'city' | 'delivery_area_key',
        label: string,
        options: Choice[],
    ) {
        const id = `delivery-${key}`;
        const error = errors[key];
        return (
            <div className={fieldClass}>
                <label htmlFor={id}>{label}</label>
                <ChoiceDropdown
                    id={id}
                    label={label}
                    value={data[key]}
                    options={options}
                    className={inputClass}
                    required
                    searchable={options.length > 6}
                    disabled={readOnly}
                    selectedLabel={addressBook ? data[key] || undefined : undefined}
                    aria-invalid={!!error}
                    aria-describedby={error ? id + '-error' : undefined}
                    onChange={(value) =>
                        onChange(
                            key === 'country_code'
                                ? {
                                      ...data,
                                      ...emptyAddress,
                                      country_code: value,
                                      phone: addressBook
                                          ? phoneForCountry(data.phone, country, countries.find(({ value: code }) => code === value))
                                          : data.phone,
                                  }
                                : { ...data, [key]: value },
                        )
                    }
                />
                <InputError id={id + '-error'} message={error} className={addressBook ? 'meridian-form-error' : undefined} />
            </div>
        );
    }

    const countryField = choice('country_code', 'Country', countries);
    const cityField = qatar
        ? addressBook
            ? choice(
                  'city',
                  'Municipality',
                  (country?.municipalities ?? []).map((name) => ({ value: name, label: name })),
              )
            : input('city', 'Municipality or city', {
                  required: true,
                  max: 100,
                  wide: true,
                  autoComplete: 'address-level2',
              })
        : emirates
          ? choice(
                'city',
                'Emirate',
                (country?.emirates ?? []).map((name) => ({ value: name, label: name })),
            )
          : input('city', 'City or locality', {
                required: true,
                max: 100,
                autoComplete: 'address-level2',
            });
    const numberedFields = (
        <>
            {input('zone_number', addressBook ? 'Zone' : 'Zone number', {
                required: true, max: 10, numeric: true, autoComplete: 'off',
            })}
            {input('street_number', addressBook ? 'Street' : 'Street number', {
                required: true, max: 10, numeric: true, autoComplete: 'off',
            })}
            {input('building_number', addressBook ? 'Building' : 'Building number', {
                required: true, max: 10, numeric: true, autoComplete: 'off',
            })}
        </>
    );
    const unitField = input(
        'unit',
        qatar
            ? addressBook ? 'Unit (optional)' : 'Unit or flat (optional)'
            : emirates ? 'Apartment or unit (optional)' : 'Address line 2 (optional)',
        { max: 50, autoComplete: 'address-line2' },
    );
    const landmarkField = input('landmark', addressBook ? 'Landmark (optional)' : 'Nearest landmark (optional)', {
        max: 120, wide: !addressBook, autoComplete: 'off',
    });
    const streetFields = (
        <>
            {areas.length > 0 && choice('delivery_area_key', 'Delivery area', areas)}
            {!emirates &&
                input('state', 'State or province (optional)', {
                    max: 100, autoComplete: 'address-level1',
                })}
            {showArea && (emirates || areas.length > 0) &&
                input('area', 'Area or community', {
                    required: true, max: 120, autoComplete: 'address-level3',
                })}
            {input('address_line', emirates ? 'Street and building or villa' : 'Street address', {
                required: true, wide: true, max: 200, autoComplete: 'address-line1',
            })}
            {unitField}
            {!emirates &&
                input('pincode', 'Postal code (if applicable)', {
                    max: 20, autoComplete: 'postal-code',
                })}
        </>
    );

    if (addressBook) {
        return (
            <div className="meridian-address-grid">
                {recipient}
                <CountryPhoneField
                    id="delivery-phone"
                    value={data.phone}
                    plan={country}
                    error={errors.phone}
                    readOnly={readOnly}
                    inputMode="numeric"
                    onChange={(phone) => onChange({ ...data, phone })}
                />
                {countryField}
                {country && cityField}
                {country && (qatar ? (
                    <>
                        <div className="meridian-address-numbered-row meridian-address-wide">
                            {numberedFields}
                        </div>
                        {unitField}
                    </>
                ) : streetFields)}
                {country && landmarkField}
            </div>
        );
    }

    return (
        <>
            <div className="meridian-auth-grid">
                {input('phone', 'Mobile number', {
                    type: 'tel', autoComplete: 'tel', max: 32, required: true,
                })}
                {countryField}
            </div>
            {countryNote && (
                <p className="meridian-auth-country-note" role="status">
                    {countryNote}
                </p>
            )}
            {country && (
                <fieldset className="meridian-auth-address">
                    <legend>Delivery address</legend>
                    <div className="meridian-auth-grid">
                        {cityField}
                        {qatar ? <>{numberedFields}{unitField}</> : streetFields}
                        {landmarkField}
                    </div>
                </fieldset>
            )}
            <div className="meridian-auth-consent">
                <label>
                    <input
                        type="checkbox"
                        name="profile_consent"
                        required
                        checked={data.profile_consent}
                        onChange={(event) =>
                            onChange({ ...data, profile_consent: event.target.checked })
                        }
                        aria-invalid={!!errors.profile_consent}
                        aria-describedby={
                            errors.profile_consent ? 'delivery-consent-error' : undefined
                        }
                    />
                    <span>Save my contact and delivery details to my Meridian account.</span>
                </label>
                {errors.profile_consent && (
                    <InputError id="delivery-consent-error" message={errors.profile_consent} />
                )}
                <label>
                    <input
                        type="checkbox"
                        name="marketing_opt_in"
                        checked={data.marketing_opt_in}
                        onChange={(event) =>
                            onChange({ ...data, marketing_opt_in: event.target.checked })
                        }
                    />
                    <span>Email me offers and product updates. I can unsubscribe at any time.</span>
                </label>
                <InputError message={errors.marketing_opt_in} />
            </div>
        </>
    );
}
