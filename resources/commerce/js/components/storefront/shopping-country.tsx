import { router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { useStorefront } from '@/hooks/storefront-state';
import {
    ShoppingCountrySwitch,
    countrySaveError,
    type ShoppingCountryState,
} from '../../../frontend/src/components/ShoppingCountrySwitch';

export type { ShoppingCountryState };

export function ShoppingCountry({
    id,
    label,
    header = false,
    locked = false,
}: { id?: string; label?: string; header?: boolean; locked?: boolean } = {}) {
    const { shoppingCountry } = usePage<{
        shoppingCountry?: ShoppingCountryState;
    }>().props;
    const { changingCountry: pending, setChangingCountry: setPending } =
        useStorefront();
    const [error, setError] = useState('');

    function changeCountry(code: string) {
        if (locked || pending || code === shoppingCountry?.current?.code) return;

        setPending(true);
        setError('');
        router.put(
            '/storefront/country',
            { shopping_country: code },
            {
                preserveScroll: true,
                preserveState: true,
                onError: (errors) =>
                    setError(errors.shopping_country ?? countrySaveError),
                onNetworkError: () => {
                    setError(countrySaveError);
                    return false;
                },
                onFinish: () => setPending(false),
            },
        );
    }

    if (header) {
        return <ShoppingCountrySwitch country={shoppingCountry} pending={pending} error={error} locked={locked} onChange={changeCountry} />;
    }

    if (!shoppingCountry?.current) return null;
    const { current, available } = shoppingCountry;

    return (
        <div className="shopping-country" aria-busy={pending}>
            <ChoiceDropdown
                id={id}
                label={
                    label ??
                    `Shopping country, ${current.name} (${current.currency})`
                }
                disabled={pending || locked}
                value={current.code}
                options={available.map((country) => ({
                    value: country.code,
                    label: `${country.name} (${country.currency})`,
                }))}
                onChange={changeCountry}
                searchable={available.length > 6}
            />
            <p
                role="status"
                className={error ? 'shopping-country-error' : 'sr-only'}
            >
                {error ||
                    (pending
                        ? 'Saving shopping country…'
                        : `Shopping in ${current.name} (${current.currency})`)}
            </p>
        </div>
    );
}
