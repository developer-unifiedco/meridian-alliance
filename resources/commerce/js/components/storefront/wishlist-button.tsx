import { Toggle } from '@ui-sdk/react/toggle';
import { Heart } from 'lucide-react';
import {
    toggleWishlist,
    useWishlistKeys,
    type WishlistKey,
} from '../../storefront/wishlist-storage';
import './wishlist-button.css';

export function WishlistButton({
    name,
    keys,
    withLabel = false,
    className,
}: {
    name: string;
    keys: readonly WishlistKey[];
    withLabel?: boolean;
    className?: string;
}) {
    const wishlist = useWishlistKeys();
    const saved = keys.some((key) => wishlist.includes(key));
    const label = saved ? 'Saved to wishlist' : 'Add to wishlist';

    return (
        <Toggle
            className={`wishlist-toggle${withLabel ? ' wishlist-toggle-label' : ''}${className ? ` ${className}` : ''}`}
            aria-label={withLabel ? undefined : `Wishlist for ${name}`}
            title={saved ? 'Remove from wishlist' : 'Add to wishlist'}
            pressed={saved}
            onPressedChange={() => toggleWishlist(keys)}
        >
            <Heart aria-hidden="true" />
            {withLabel && label}
        </Toggle>
    );
}
