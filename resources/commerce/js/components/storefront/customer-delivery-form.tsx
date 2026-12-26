import { useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
    CustomerDeliveryFields,
    newDeliveryDraft,
    type DeliveryCountry,
    type DeliveryDraft,
} from './customer-delivery-fields';

export type CustomerDeliveryDetails = {
    countries: DeliveryCountry[];
    initialCountry: string | null;
    address: { [K in keyof DeliveryDraft]?: DeliveryDraft[K] | null };
    phone: string | null;
    area: string | null;
    consented: boolean;
    marketing: boolean;
};

type Props = CustomerDeliveryDetails & {
    action: string;
    method: 'post' | 'put';
    submitLabel: string;
    attempt?: string;
    checkoutCountry?: { code: string; name: string } | null;
};

export function CustomerDeliveryForm({
    countries,
    initialCountry,
    address,
    phone,
    area,
    consented,
    marketing,
    action,
    method,
    submitLabel,
    attempt,
    checkoutCountry,
}: Props) {
    const form = useForm(
        newDeliveryDraft(countries, initialCountry, {
            ...address,
            phone: phone ?? '',
            area: area ?? '',
            profile_consent: consented,
            marketing_opt_in: marketing,
        }),
    );
    const element = useRef<HTMLFormElement>(null);
    const [focusError, setFocusError] = useState(false);

    useEffect(() => {
        if (!focusError) return;
        const invalid = element.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        if (invalid) {
            invalid.focus();
            setFocusError(false);
        }
    }, [focusError, form.errors]);
    const countryNote =
        checkoutCountry && form.data.country_code !== checkoutCountry.code
            ? `This checkout is for ${checkoutCountry.name}. To use this address, start checkout in the address’s country.`
            : undefined;

    function changeDetails(data: DeliveryDraft) {
        const changed = (Object.keys(data) as (keyof DeliveryDraft)[]).filter(
            (field) => data[field] !== form.data[field] && form.errors[field],
        );

        form.setData(data);
        if (changed.length) form.clearErrors(...changed);
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (form.processing) return;

        form.transform((data) => (attempt ? { ...data, attempt } : data));
        form.submit(method, action, {
            preserveScroll: true,
            onError: () => setFocusError(true),
        });
    }

    return (
        <form
            ref={element}
            className="meridian-auth-form"
            onSubmit={submit}
            aria-busy={form.processing}
        >
            <CustomerDeliveryFields
                data={form.data}
                countries={countries}
                errors={form.errors}
                onChange={changeDetails}
                countryNote={countryNote}
            />
            {countries.length === 0 && (
                <p role="status" className="meridian-auth-country-note">
                    No delivery countries are available right now. Try again later.
                </p>
            )}
            <div className="meridian-auth-actions">
                <Button
                    type="submit"
                    className="meridian-auth-primary"
                    disabled={form.processing || countries.length === 0}
                >
                    {form.processing ? 'Saving details…' : submitLabel}
                </Button>
            </div>
        </form>
    );
}
