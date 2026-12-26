import { StorefrontLink } from '@/components/storefront/storefront-link';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { Link } from '@inertiajs/react';
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type MouseEvent,
    type RefObject,
} from 'react';
import { BagContents } from '@/components/storefront/bag-contents';
import { CustomerSignInDialog } from '@/components/storefront/customer-sign-in-dialog';
import { ProductCard } from '@/components/storefront/product-card';
import { useStorefront } from '@/hooks/use-storefront';
import { productWishKeys, skuWishKey, useWishlistKeys } from '@/storefront/wishlist-storage';
import { products as listedProducts } from '../../../frontend/src/catalogue';
import { ListedProductCard } from '../../../frontend/src/components/ProductRails';

function useNativeDialog(
    ref: RefObject<HTMLDialogElement | null>,
    open: boolean,
    onClose: () => void,
) {
    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) {
            return;
        }
        if (open) {
            if (!dialog.open) {
                dialog.showModal();
            }
        } else if (dialog.open) {
            dialog.close();
        }
    }, [ref, open]);

    const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
        const dialog = ref.current;
        if (!dialog || event.target !== dialog) {
            return;
        }
        const box = dialog.getBoundingClientRect();
        if (
            event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom
        ) {
            onClose();
        }
    };

    return { handleBackdropClick };
}

export function StorefrontDialogs() {
    const {
        shoppingProducts,
        catalogue,
        catalogueError,
        currency,
        wishes,
        wishlistOpen,
        closeWishlist,
        bagOpen,
        closeBag,
        infoModal,
        closeInfo,
        toastMessage,
    } = useStorefront();
    const savedKeys = useWishlistKeys();

    const shopDialogRef = useRef<HTMLDialogElement | null>(null);
    const bagDialogRef = useRef<HTMLDialogElement | null>(null);
    const infoDialogRef = useRef<HTMLDialogElement | null>(null);
    const [bagDialogElement, setBagDialogElement] =
        useState<HTMLDialogElement | null>(null);
    const bindBagDialog = useCallback((element: HTMLDialogElement | null) => {
        bagDialogRef.current = element;
        setBagDialogElement(element);
    }, []);

    const [wishSearch, setWishSearch] = useState('');
    const [wishCategory, setWishCategory] = useState('All');
    const [wishSort, setWishSort] = useState<'featured' | 'low' | 'high'>(
        'featured',
    );

    const resetWishlistFilters = () => {
        setWishSearch('');
        setWishCategory('All');
        setWishSort('featured');
    };

    const handleCloseWishlist = () => {
        closeWishlist();
        resetWishlistFilters();
    };

    const shopDialogProps = useNativeDialog(
        shopDialogRef,
        wishlistOpen,
        handleCloseWishlist,
    );
    const bagDialogProps = useNativeDialog(bagDialogRef, bagOpen, closeBag);
    const infoDialogProps = useNativeDialog(
        infoDialogRef,
        infoModal !== null,
        closeInfo,
    );

    const savedProducts = useMemo(() => {
        const retail = shoppingProducts.filter((product) => wishes.includes(product.id));
        const represented = new Set(retail.flatMap(productWishKeys));
        return [
            ...retail,
            ...listedProducts.filter(({ sku }) => {
                const key = skuWishKey(sku);
                return savedKeys.includes(key) && !represented.has(key);
            }),
        ];
    }, [shoppingProducts, wishes, savedKeys]);

    const wishedProducts = useMemo(() => {
        const query = wishSearch.trim().toLowerCase();
        const filtered = savedProducts.filter(
            (product) =>
                (wishCategory === 'All' || product.category === wishCategory) &&
                `${product.name} ${product.brand} ${product.category} ${'size' in product ? product.size : product.pack}`
                    .toLowerCase()
                    .includes(query),
        );

        return [...filtered].sort((a, b) => {
            if (wishSort === 'featured') {
                return 0;
            }
            const left = 'price' in a ? a.price : null;
            const right = 'price' in b ? b.price : null;
            if (left === null) return right === null ? 0 : 1;
            if (right === null) return -1;
            return wishSort === 'low' ? left - right : right - left;
        });
    }, [savedProducts, wishSearch, wishCategory, wishSort]);

    const emptyWishlistMessage = savedProducts.length
        ? 'No saved products match these filters.'
        : 'Tap a heart on any product to save it here.';

    return (
        <>
            <dialog
                ref={shopDialogRef}
                id="shop-dialog"
                className="shop-dialog"
                aria-labelledby="shop-title"
                onClose={handleCloseWishlist}
                onClick={shopDialogProps.handleBackdropClick}
            >
                <div className="dialog-header">
                    <div>
                        <h2 id="shop-title">Saved products</h2>
                    </div>
                    <button
                        type="button"
                        className="icon close-dialog"
                        aria-label="Close wishlist"
                        onClick={handleCloseWishlist}
                    >
                        ✕
                    </button>
                </div>
                <div className="shop-tools">
                    <label className="shop-search">
                        <span className="sr-only">
                            Search products and brands
                        </span>
                        <input
                            type="search"
                            id="shop-search"
                            value={wishSearch}
                            onChange={(e) => setWishSearch(e.target.value)}
                            placeholder="Search products, brands, or categories…"
                        />
                    </label>
                    <ChoiceDropdown
                        id="shop-filter"
                        value={wishCategory}
                        onChange={(value) => setWishCategory(value)}
                        label="Filter category"
                        options={Array.from(
                            new Set([
                                'All',
                                ...(catalogue?.categories
                                    .filter((c) => !c.parentId)
                                    .map((c) => c.label) ?? []),
                                ...savedProducts
                                    .filter((p) => p.category)
                                    .map((p) => p.category),
                            ]),
                            (label) => ({ value: label, label }),
                        )}
                    />
                    <ChoiceDropdown
                        id="shop-sort"
                        value={wishSort}
                        onChange={(value) =>
                            setWishSort(value as 'featured' | 'low' | 'high')
                        }
                        label="Sort products"
                        options={[
                            { value: 'featured', label: 'Featured' },
                            { value: 'low', label: 'Price low to high' },
                            { value: 'high', label: 'Price high to low' },
                        ]}
                    />
                </div>
                {currency && <p className="sample-note">Prices in {currency}</p>}
                <div className="product-grid" id="shop-products">
                    {wishedProducts.length > 0 ? (
                        wishedProducts.map((product) =>
                            'id' in product ? (
                                <ProductCard key={product.id} product={product} />
                            ) : (
                                <ListedProductCard key={product.sku} product={product} link={StorefrontLink} />
                            ),
                        )
                    ) : (
                        <div className="empty-state">
                            {catalogue
                                ? emptyWishlistMessage
                                : catalogueError
                                  ? 'Unable to load wishlist products.'
                                  : 'Loading wishlist…'}
                            <br />
                            <Link
                                className="button"
                                href="/products"
                                onClick={handleCloseWishlist}
                            >
                                Explore all products
                            </Link>
                        </div>
                    )}
                </div>
            </dialog>

            <dialog
                ref={bindBagDialog}
                id="bag-dialog"
                className="bag-dialog"
                aria-labelledby="bag-dialog-title"
                onClose={closeBag}
                onClick={bagDialogProps.handleBackdropClick}
            >
                <div className="dialog-header">
                    <h2 id="bag-dialog-title">Your bag</h2>
                    <button
                        type="button"
                        className="icon close-dialog"
                        aria-label="Close bag"
                        onClick={closeBag}
                    >
                        ✕
                    </button>
                </div>
                {bagOpen && <BagContents />}
            </dialog>

            <dialog
                ref={infoDialogRef}
                id="info-dialog"
                aria-labelledby="store-info-heading"
                className="info-dialog"
                onClose={closeInfo}
                onClick={infoDialogProps.handleBackdropClick}
            >
                <button
                    type="button"
                    className="icon close-dialog"
                    aria-label="Close details"
                    onClick={closeInfo}
                >
                    ✕
                </button>
                <div id="info-content">
                    {infoModal?.kind === 'privacy' && (
                        <>
                            <h2 id="store-info-heading">Privacy</h2>
                            <p>Your browser stores your bag and saved products. Checkout uses your contact and delivery details to fulfil your order.</p>
                            <Link className="text-link" href="/my-support" onClick={closeInfo}>Contact support about your data</Link>
                        </>
                    )}
                    {infoModal?.kind === 'policies' && (
                        <>
                            <h2 id="store-info-heading">Delivery and returns</h2>
                            <p>Checkout shows the delivery fee and estimate for your confirmed address. Open My Orders to track shipments, cancel before dispatch or request a return after delivery.</p>
                            <Link className="text-link" href="/my-orders" onClick={closeInfo}>My orders</Link>
                        </>
                    )}
                </div>
            </dialog>

            <CustomerSignInDialog
                container={bagOpen ? bagDialogElement : null}
            />

            <div
                id="toast"
                role="status"
                aria-live="polite"
                className={toastMessage ? 'show' : undefined}
            >
                {toastMessage ?? ''}
            </div>
        </>
    );
}
