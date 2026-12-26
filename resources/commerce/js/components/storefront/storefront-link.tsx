import { Link, type InertiaLinkProps } from '@inertiajs/react';
import type { ComponentPropsWithRef } from 'react';

const storefrontPage =
    /^\/(?:|(?:products|categories|brands|collections|checkout|my-profile|my-addresses|my-notifications|my-order-updates)\/?)$/;
const storefrontDetail =
    /^\/(?:discover\/(?:products|categories|brands|collections)\/[0-9]+|my-(?:orders|support)(?:\/[^/]+)?)\/?$/;

type StorefrontLinkProps = Pick<
    ComponentPropsWithRef<'a'>,
    | 'href'
    | 'children'
    | 'className'
    | 'aria-label'
    | 'aria-current'
    | 'id'
    | 'ref'
    | 'target'
    | 'rel'
    | 'download'
> &
    Pick<InertiaLinkProps, 'onClick'>;

export function StorefrontLink({ href, ...props }: StorefrontLinkProps) {
    const path = href?.split(/[?#]/, 1)[0] ?? '';
    const inApp = storefrontPage.test(path) || storefrontDetail.test(path);

    return href &&
        inApp &&
        !props.download &&
        (!props.target || props.target === '_self') ? (
        <Link href={href} {...props} />
    ) : (
        <a href={href} {...props} />
    );
}
