import { router, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { CountryPhoneField, phoneForCountry, phoneForInput, type MobilePlan } from '@/components/storefront/country-phone-field';
import { CustomerAccountPage } from '@/components/storefront/customer-account-page';
import type { DeliveryCountry } from '@/components/storefront/customer-delivery-fields';
import { SavedAddresses, type SavedAddress } from '@/components/storefront/saved-addresses';

type Country = MobilePlan & { value: string; label: string };

type Profile = {
    name: string;
    email: string;
    phone: string | null;
    country: string | null;
    marketing: boolean;
};

export default function CustomerProfile({
    profile,
    countries,
    deliveryCountries,
    addressTypes,
    addresses,
}: {
    profile: Profile;
    countries: Country[];
    deliveryCountries: DeliveryCountry[];
    addressTypes: string[];
    addresses: SavedAddress[];
}) {
    const initialPlan = countries.find(({ value }) => value === profile.country);
    const form = useForm({
        name: profile.name,
        phone: phoneForInput(profile.phone ?? '', initialPlan?.callingCode),
        profile_country: profile.country ?? '',
    });
    const details = useRef<HTMLFormElement>(null);
    const [saveError, setSaveError] = useState('');
    const [focusError, setFocusError] = useState(false);
    const country = countries.find(({ value }) => value === form.data.profile_country);
    useEffect(() => {
        if (!form.isDirty) return;
        function warnBeforeLeaving(event: BeforeUnloadEvent) {
            event.preventDefault();
            event.returnValue = '';
        }
        window.addEventListener('beforeunload', warnBeforeLeaving);
        return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
    }, [form.isDirty]);

    useEffect(() => {
        if (!focusError) return;
        const field = details.current?.querySelector<HTMLElement>(
            '[aria-invalid="true"]',
        );
        if (field) {
            field.focus();
            setFocusError(false);
        }
    }, [focusError, form.errors]);

    function change(key: keyof typeof form.data, value: string) {
        form.setData(key, value);
        form.clearErrors(key);
        setSaveError('');
    }

    function changeCountry(value: string) {
        const nextPlan = countries.find((option) => option.value === value);
        form.setData({
            ...form.data,
            profile_country: value,
            phone: phoneForCountry(form.data.phone, country, nextPlan),
        });
        form.clearErrors('profile_country', 'phone');
        setSaveError('');
    }

    function saveDetails(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!form.isDirty || form.processing) return;
        setSaveError('');
        form.put('/my-profile', {
            preserveScroll: true,
            errorBag: 'profileDetails',
            onError: () => setFocusError(true),
            onNetworkError: () => {
                setSaveError('Couldn’t save your details. Try again.');
                return false;
            },
        });
    }

    function confirmNavigation() {
        return !form.isDirty || window.confirm('Leave without saving your profile changes?');
    }

    const { errors } = form;
    return (
        <CustomerAccountPage active="profile" onBeforeNavigate={confirmNavigation}>
            <div className="meridian-profile-stack">
                <form
                    ref={details}
                    className="meridian-profile-stack"
                    onSubmit={saveDetails}
                    aria-busy={form.processing}
                >
                    <section
                        className="meridian-profile-card"
                        aria-labelledby="personal-heading"
                    >
                        <h2 id="personal-heading">Personal details</h2>
                        <div className="meridian-profile-grid">
                            <div className="meridian-form-field">
                                <label htmlFor="profile-name">Name</label>
                                <input
                                    id="profile-name"
                                    name="name"
                                    className="meridian-form-input"
                                    autoComplete="name"
                                    readOnly={form.processing}
                                    required
                                    maxLength={255}
                                    value={form.data.name}
                                    onChange={(event) => change('name', event.target.value)}
                                    aria-invalid={!!errors.name}
                                    aria-describedby={
                                        errors.name ? 'profile-name-error' : undefined
                                    }
                                />
                                {errors.name && (
                                    <p id="profile-name-error" className="meridian-form-error">
                                        {errors.name}
                                    </p>
                                )}
                            </div>
                            <div className="meridian-form-field">
                                <label htmlFor="profile-email">Email address</label>
                                <input
                                    id="profile-email"
                                    name="email"
                                    type="email"
                                    className="meridian-form-input"
                                    autoComplete="email"
                                    spellCheck={false}
                                    value={profile.email}
                                    readOnly
                                />
                            </div>
                        </div>
                    </section>
                    <section
                        className="meridian-profile-card"
                        aria-labelledby="contact-heading"
                    >
                        <h2 id="contact-heading">Contact and delivery</h2>
                        <div className="meridian-profile-grid">
                            <CountryPhoneField
                                id="profile-phone"
                                value={form.data.phone}
                                plan={country}
                                error={errors.phone}
                                readOnly={form.processing}
                                onChange={(value) => change('phone', value)}
                            />
                            <div className="meridian-form-field">
                                <label htmlFor="profile-country">Country</label>
                                <ChoiceDropdown
                                    id="profile-country"
                                    name="profile_country"
                                    label="Country"
                                    className="meridian-form-input"
                                    value={form.data.profile_country}
                                    options={countries}
                                    onChange={changeCountry}
                                    searchable={countries.length > 6}
                                    disabled={form.processing}
                                    required
                                    aria-invalid={!!errors.profile_country}
                                    aria-describedby={
                                        errors.profile_country
                                            ? 'profile-country-error'
                                            : undefined
                                    }
                                />
                                {errors.profile_country && (
                                    <p
                                        id="profile-country-error"
                                        className="meridian-form-error"
                                    >
                                        {errors.profile_country}
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className="meridian-profile-save">
                            <p className="meridian-profile-help">
                                We save these details to manage your account and contact
                                you about orders.
                            </p>
                            <div className="meridian-profile-actions">
                                <span
                                    role="status"
                                    className={
                                        saveError
                                            ? 'meridian-form-error'
                                            : 'meridian-profile-status'
                                    }
                                >
                                    {saveError ||
                                        (form.recentlySuccessful && !form.isDirty ? 'Saved' : '')}
                                </span>
                                <Button
                                    className="meridian-form-button"
                                    type="submit"
                                    disabled={!form.isDirty || form.processing}
                                >
                                    {form.processing ? 'Saving…' : 'Save details'}
                                </Button>
                            </div>
                        </div>
                    </section>
                </form>
                <SavedAddresses
                    addressTypes={addressTypes}
                    addresses={addresses}
                    countries={deliveryCountries}
                    initialCountry={profile.country}
                />
                <EmailPreferences marketing={profile.marketing} />
            </div>
        </CustomerAccountPage>
    );
}

function EmailPreferences({ marketing }: { marketing: boolean }) {
    const [pending, setPending] = useState<boolean | null>(null);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');

    function update(marketingOptIn: boolean) {
        if (pending !== null) return;
        setPending(marketingOptIn);
        setError('');
        setStatus('Saving…');
        function failed(message = 'Couldn’t save your email preference. Try again.') {
            setStatus('');
            setError(message);
        }
        router.put(
            '/my-profile/marketing',
            { marketing_opt_in: marketingOptIn },
            {
                preserveScroll: true,
                preserveState: true,
                errorBag: 'emailPreferences',
                onSuccess: () => setStatus('Saved'),
                onError: (errors) => failed(errors.marketing_opt_in),
                onNetworkError: () => {
                    failed();
                    return false;
                },
                onFinish: () => setPending(null),
            },
        );
    }

    return (
        <section className="meridian-profile-card" aria-labelledby="preferences-heading">
            <h2 id="preferences-heading">Email preferences</h2>
            <div>
                <label className="meridian-form-check">
                    <input
                        type="checkbox"
                        name="marketing_opt_in"
                        checked={pending ?? marketing}
                        aria-disabled={pending !== null}
                        onChange={(event) => update(event.target.checked)}
                        aria-describedby="email-preferences-status"
                        aria-invalid={!!error}
                    />
                    <span>
                        Send me offers and product updates by email. I can unsubscribe at any time.
                    </span>
                </label>
                <p
                    id="email-preferences-status"
                    role="status"
                    className={error ? 'meridian-form-error' : 'meridian-profile-status'}
                >
                    {error || status}
                </p>
            </div>
        </section>
    );
}
