import { router, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import type { ShoppingProduct } from '@/data/catalogue';
import type { ShoppingCountryState } from '@/components/storefront/shopping-country';
import { StorefrontState } from './storefront-state';

export { useStorefront, type BrowseOptions } from './storefront-state';

const visit = (path: string) => router.visit(path);
const reloadCountry = () => router.reload();

export function StorefrontProvider({ children }: { children: ReactNode }) {
    const { url, component, props } = usePage<{
        product?: ShoppingProduct;
        similarProducts?: ShoppingProduct[];
        shoppingCountry?: ShoppingCountryState;
    }>();
    const pageProduct =
        component === 'product-details' ? props.product : undefined;

    return (
        <StorefrontState
            key={props.auth.user?.id ?? 'guest'}
            customerId={props.auth.user?.id}
            route={url.split(/[?#]/, 1)[0]}
            countryCode={props.shoppingCountry?.current?.code ?? null}
            currency={props.shoppingCountry?.current?.currency ?? null}
            pageProduct={pageProduct}
            similarProducts={pageProduct ? props.similarProducts : undefined}
            visit={visit}
            reloadCountry={reloadCountry}
        >
            {children}
        </StorefrontState>
    );
}
