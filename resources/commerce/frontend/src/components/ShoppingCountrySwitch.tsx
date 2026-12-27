import { useEffect, useState } from 'react';
import { ChoiceDropdown } from '../../../js/components/choice-dropdown';
import type { StorefrontChatConfig } from '../../../js/types/chatbot';

type Country = { code: string; name: string; currency: string };
export type ShoppingCountryState = {
    current: Country | null;
    available: Country[];
};

export const countrySaveError = 'Couldn’t save your shopping country. Try again.';

function countryIcon() {
    return (
        <svg className="icon country-switch-icon" aria-hidden="true">
            <use href="#icon-globe" />
        </svg>
    );
}

export function ShoppingCountrySwitch({
    country,
    pending = false,
    error,
    notice,
    locked = false,
    onChange,
}: {
    country?: ShoppingCountryState;
    pending?: boolean;
    error?: string;
    notice?: string;
    locked?: boolean;
    onChange: (code: string) => void;
}) {
    const current = country?.current;
    const available = country?.available ?? [];
    const loading = !country && !error;
    const shortName = current?.code === 'AE' ? 'UAE' : current?.name;
    const mobileName = current?.code === 'AE' || current?.code === 'QA' ? shortName : current?.code;

    return (
        <div className="country-switch" aria-busy={loading || pending} data-locked={locked || undefined}>
            {current ? (
                <ChoiceDropdown
                    label={locked
                        ? `Shopping in ${current.name} (${current.currency}), locked during checkout`
                        : `Shopping in ${current.name} (${current.currency})`}
                    className="country-switch-trigger"
                    popupClassName="country-switch-popup"
                    leadingIcon={countryIcon()}
                    triggerValue={
                        <span className="country-switch-value" aria-hidden="true">
                            <span className="country-switch-market">
                                <span className="country-switch-label">Shopping in</span>
                                <span className="country-switch-full">{shortName}</span>
                                <span className="country-switch-code">{mobileName}</span>
                            </span>
                            <span className="country-switch-currency">{current.currency}</span>
                        </span>
                    }
                    value={current.code}
                    disabled={pending || locked}
                    options={available.map((item) => ({
                        value: item.code,
                        label: `${item.name} (${item.currency})`,
                    }))}
                    renderItem={({ value, label }) => {
                        const option = available.find((item) => item.code === value);
                        return option ? (
                            <span className="country-switch-option">
                                <span>{option.name}</span>
                                <span className="country-switch-option-currency">
                                    {option.currency}
                                </span>
                            </span>
                        ) : (
                            label
                        );
                    }}
                    searchable={available.length > 6}
                    popupNote={notice}
                    onChange={onChange}
                />
            ) : (
                <span
                    className="country-switch-idle"
                    aria-label={
                        loading ? 'Loading shopping countries' : 'Shopping countries unavailable'
                    }
                >
                    {countryIcon()}
                    <span>Country</span>
                </span>
            )}
            <p role="status" className={error ? 'country-switch-error' : 'sr-only'}>
                {error || (pending ? 'Saving shopping country…' : '')}
            </p>
        </div>
    );
}

export type StorefrontSession = {
    customer: { id: number } | null;
    shoppingCountry: ShoppingCountryState;
    chatbot?: StorefrontChatConfig;
};

export async function loadStorefrontSession(signal?: AbortSignal): Promise<StorefrontSession> {
    const response = await fetch('/storefront/session', {
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        signal,
    });
    if (!response.ok) throw new Error('Could not load storefront session');
    return response.json();
}

export function useStandaloneShopping(session: StorefrontSession | null) {
    const country = session?.shoppingCountry;
    const [pending, setPending] = useState(false);
    const [error, setError] = useState(
        session ? '' : 'Couldn’t load shopping countries. Refresh the page to try again.',
    );

    useEffect(() => {
        const controller = new AbortController();
        const restored = async (event: PageTransitionEvent) => {
            if (!event.persisted) return;

            try {
                const current = await loadStorefrontSession(controller.signal);
                if (
                    current.customer?.id !== session?.customer?.id ||
                    current.shoppingCountry.current?.code !== session?.shoppingCountry.current?.code ||
                    current.chatbot?.scope !== session?.chatbot?.scope ||
                    current.chatbot?.enabled !== session?.chatbot?.enabled
                ) {
                    window.location.reload();
                }
            } catch {
                // Keep the page usable if the session refresh is interrupted.
            }
        };

        window.addEventListener('pageshow', restored);
        return () => {
            controller.abort();
            window.removeEventListener('pageshow', restored);
        };
    }, [session]);

    async function changeCountry(code: string) {
        if (pending || code === country?.current?.code) return;
        setPending(true);
        setError('');

        try {
            const csrf = document.cookie
                .split('; ')
                .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
                ?.slice('XSRF-TOKEN='.length);
            const response = await fetch('/storefront/country', {
                method: 'PUT',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-XSRF-TOKEN': decodeURIComponent(csrf ?? ''),
                },
                body: JSON.stringify({ shopping_country: code }),
            });

            if (response.status === 422) {
                const { errors } = await response.json();
                setError(errors?.shopping_country?.[0] ?? countrySaveError);
            } else if (response.ok && response.redirected) {
                const target = new URL(response.url);
                if (target.origin !== window.location.origin)
                    throw new Error('Unexpected shopping country redirect');

                if (
                    target.pathname === window.location.pathname &&
                    target.search === window.location.search
                ) {
                    window.location.reload();
                } else {
                    window.location.assign(target.href);
                }
                return;
            } else {
                setError(countrySaveError);
            }
        } catch {
            setError(countrySaveError);
        }
        setPending(false);
    }

    return { session, country, pending, error, changeCountry };
}
