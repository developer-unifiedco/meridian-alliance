import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import {
    type BagItem,
    type StoreCatalogue,
    type ProductId,
    type ProductVariant,
    type ShoppingProduct,
} from '@/data/catalogue';
import {
    useBagQuote,
    type BagQuote,
    type QuotedBagLine,
} from './use-bag-quote';
import { trackCart } from '../storefront/activity';
import { bagLimit, consolidateBag } from '../storefront/bag-storage';
import { useShoppingBag } from './use-shopping-bag';
import { productWishKeys, toggleWishlist, useWishlistKeys } from '../storefront/wishlist-storage';

type InfoModalState =
    | { kind: 'privacy' }
    | { kind: 'policies' }
    | null;

export type BrowseOptions = {
    brand?: string;
    focus?: string;
};

type BagLine = BagItem & {
    productName: string;
    variantName?: string;
    offer: QuotedBagLine | null;
};

type StorefrontContextValue = {
    readOnly: boolean;
    bag: BagLine[];
    bagCount: number;
    bagQuote: BagQuote | null;
    bagChecking: boolean;
    bagQuoteFailed: boolean;
    refreshBag: () => void;
    changingCountry: boolean;
    setChangingCountry: (changing: boolean) => void;
    wishes: ProductId[];
    shoppingProducts: ShoppingProduct[];
    productsById: ReadonlyMap<ProductId, ShoppingProduct>;
    wishlistOpen: boolean;
    bagOpen: boolean;
    infoModal: InfoModalState;
    toastMessage: string | null;
    searchInputRef: React.RefObject<HTMLInputElement | null>;
    onSearchTrigger: () => void;
    setCatalogueSearchHandler: (handler: (() => void) | null) => void;
    addToBag: (product: ShoppingProduct, variant?: ProductVariant) => void;
    updateQuantity: (line: BagItem, delta: number) => void;
    removeFromBag: (line: BagItem) => void;
    removePurchasedItems: (
        items: { variantId: number; quantity: number }[],
    ) => void;
    toggleWish: (product: ShoppingProduct) => void;
    openWishlist: () => void;
    closeWishlist: () => void;
    openBag: () => void;
    closeBag: () => void;
    catalogue: StoreCatalogue | null;
    currency: string | null;
    catalogueError: boolean;
    retryCatalogue: () => void;
    openInfo: (kind: 'privacy' | 'policies') => void;
    closeInfo: () => void;
    browse: (
        category?: string,
        query?: string,
        options?: BrowseOptions,
    ) => void;
};

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

function isSameBagLine(item: BagItem, line: BagItem) {
    return item.id === line.id && item.variantId === line.variantId;
}

const noProducts: ShoppingProduct[] = [];

function matchesQuote(
    item: BagItem,
    quote: QuotedBagLine | null | undefined,
): quote is QuotedBagLine {
    return Boolean(
        quote &&
        item.id === 'catalogue:' + quote.productId &&
        (item.variantId ?? null) === quote.requestedVariantId,
    );
}

export function StorefrontState({
    children,
    route,
    pageProduct,
    similarProducts,
    initialProducts = noProducts,
    countryCode,
    currency = null,
    visit,
    reloadCountry,
    customerId,
    readOnly = false,
    loadCatalogue = true,
}: {
    children: ReactNode;
    route: string;
    pageProduct?: ShoppingProduct;
    similarProducts?: ShoppingProduct[];
    initialProducts?: ShoppingProduct[];
    countryCode?: string | null;
    currency?: string | null;
    visit?: (path: string) => void;
    reloadCountry?: () => void;
    customerId?: number | string | null;
    readOnly?: boolean;
    loadCatalogue?: boolean;
}) {
    const [changingCountry, setChangingCountry] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const retryCatalogue = useCallback(() => setAttempt((n) => n + 1), []);
    const [loadedCatalogue, setCatalogue] = useState<StoreCatalogue | null>(
        null,
    );
    const catalogue =
        countryCode === undefined ||
        loadedCatalogue?.countryCode === countryCode
            ? loadedCatalogue
            : null;
    const [catalogueError, setCatalogueError] = useState(false);
    const catalogueProducts = catalogue?.products ?? initialProducts;
    const { items: savedBag, setBag, loading: loadingBag, failed: accountBagFailed, retry: retryAccountBag } = useShoppingBag(readOnly ? null : customerId, readOnly);
    useEffect(() => {
        if (!loadCatalogue) return;
        const controller = new AbortController();
        setCatalogueError(false);
        fetch('/api/storefront/catalogue', {
            headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            signal: controller.signal,
        })
            .then(async (response) => {
                if (!response.ok) throw new Error('Catalogue request failed');
                const data: StoreCatalogue = await response.json();
                if (controller.signal.aborted) return;
                setCatalogue(data);
            })
            .catch(() => {
                if (!controller.signal.aborted) setCatalogueError(true);
            });
        return () => controller.abort();
    }, [route, attempt, countryCode, loadCatalogue]);
    const savedWishes = useWishlistKeys();
    const productsById = useMemo(() => {
        const products = new Map(
            catalogueProducts.map((product) => [product.id, product]),
        );
        for (const product of similarProducts ?? noProducts) {
            products.set(product.id, product);
        }
        if (pageProduct) products.set(pageProduct.id, pageProduct);
        return products;
    }, [catalogueProducts, pageProduct, similarProducts]);
    const shoppingProducts = useMemo(
        () =>
            pageProduct ? Array.from(productsById.values()) : catalogueProducts,
        [catalogueProducts, pageProduct, productsById],
    );
    const {
        quote: bagQuote,
        checking: checkingQuote,
        failed: quoteFailed,
        refresh: requestBagRefresh,
    } = useBagQuote(readOnly ? [] : savedBag, countryCode, changingCountry, reloadCountry);

    const bagChecking = loadingBag || checkingQuote;
    const bagQuoteFailed = accountBagFailed || quoteFailed;
    const refreshBag = useCallback(() => {
        retryAccountBag();
        requestBagRefresh();
    }, [requestBagRefresh, retryAccountBag]);

    useEffect(() => {
        if (!bagQuote) return;
        setBag((items) => {
            let changed = false;
            const updated = items.map((item, index) => {
                const line = bagQuote.lines[index];
                if (
                    !matchesQuote(item, line) ||
                    (item.variantId === line.variantId &&
                        item.productName === line.productName &&
                        item.variantName === line.variantName)
                ) {
                    return item;
                }
                changed = true;
                return {
                    ...item,
                    variantId: line.variantId,
                    productName: line.productName,
                    variantName: line.variantName,
                };
            });
            return changed ? consolidateBag(updated) : items;
        });
    }, [bagQuote, setBag]);

    const bag = useMemo<BagLine[]>(
        () =>
            savedBag.map((item, index) => {
                const quoted = bagQuote?.lines[index];
                const offer = matchesQuote(item, quoted) ? quoted : null;
                const product = productsById.get(item.id);
                return {
                    ...item,
                    offer,
                    productName:
                        offer?.productName ??
                        item.productName ??
                        product?.name ??
                        'Saved product',
                    variantName:
                        offer?.variantName ??
                        item.variantName ??
                        product?.variants.find(
                            (variant) => variant.id === item.variantId,
                        )?.name,
                };
            }),
        [savedBag, bagQuote, productsById],
    );
    const wishes = useMemo(
        () =>
            Array.from(productsById.values())
                .filter((product) => productWishKeys(product).some((key) => savedWishes.includes(key)))
                .map((product) => product.id),
        [savedWishes, productsById],
    );
    const [wishlistOpen, setWishlistOpen] = useState(false);
    const [bagOpen, setBagOpen] = useState(false);
    const [infoModal, setInfoModal] = useState<InfoModalState>(null);
    useEffect(() => {
        setWishlistOpen(false);
        setBagOpen(false);
        setInfoModal(null);
    }, [route]);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const toastTimerRef = useRef<number | null>(null);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const catalogueSearchHandlerRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        trackCart(savedBag);
    }, [savedBag, countryCode]);

    useEffect(() => {
        const anyOpen = wishlistOpen || bagOpen || infoModal !== null;
        document.body.classList.toggle('nm-dialog-open', anyOpen);
        return () => {
            document.body.classList.remove('nm-dialog-open');
        };
    }, [wishlistOpen, bagOpen, infoModal]);

    const showToast = useCallback((text: string) => {
        setToastMessage(text);
        if (toastTimerRef.current !== null) {
            window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => {
            setToastMessage(null);
        }, 2800);
    }, []);

    useEffect(() => {
        return () => {
            if (toastTimerRef.current !== null) {
                window.clearTimeout(toastTimerRef.current);
            }
        };
    }, []);

    const addToBag = useCallback(
        (product: ShoppingProduct, variant = product.variants[0]) => {
            if (readOnly || !variant || variant.available === false) return;
            const id = product.id;
            const variantId = variant.id;
            const matchesSelection = (item: BagItem) =>
                item.id === id &&
                (item.variantId ?? product.variants[0]?.id) === variantId;
            setBag((prev) => {
                const existing = prev.find(matchesSelection);
                if (existing && existing.quantity >= 99) {
                    showToast(
                        'You’ve reached the quantity limit for this item.',
                    );
                    return prev;
                }
                if (!existing && prev.length >= bagLimit) {
                    showToast('Your bag has reached 100 different items.');
                    return prev;
                }
                showToast('Added to your bag.');
                if (existing) {
                    return prev.map((item) =>
                        matchesSelection(item)
                            ? {
                                  ...item,
                                  variantId,
                                  quantity: item.quantity + 1,
                              }
                            : item,
                    );
                }
                return [
                    ...prev,
                    {
                        id,
                        variantId,
                        quantity: 1,
                        productName: product.name,
                        variantName: variant.name,
                    },
                ];
            });
        },
        [readOnly, setBag, showToast],
    );

    const updateQuantity = useCallback((line: BagItem, delta: number) => {
        setBag((prev) =>
            prev
                .map((item) =>
                    isSameBagLine(item, line)
                        ? {
                              ...item,
                              quantity: Math.min(99, item.quantity + delta),
                          }
                        : item,
                )
                .filter((item) => item.quantity > 0),
        );
    }, [setBag]);

    const removeFromBag = useCallback((line: BagItem) => {
        setBag((prev) => prev.filter((item) => !isSameBagLine(item, line)));
    }, [setBag]);

    const removePurchasedItems = useCallback(
        (items: { variantId: number; quantity: number }[]) => {
            const purchased = new Map(
                items.map(({ variantId, quantity }) => [variantId, quantity]),
            );
            setBag((prev) =>
                prev
                    .map((item) => ({
                        ...item,
                        quantity:
                            item.quantity -
                            (purchased.get(item.variantId ?? 0) ?? 0),
                    }))
                    .filter((item) => item.quantity > 0),
            );
        },
        [setBag],
    );

    const toggleWish = useCallback((product: ShoppingProduct) => {
        toggleWishlist(productWishKeys(product));
    }, []);

    const browse = useCallback(
        (category = 'All', query = '', options: BrowseOptions = {}) => {
            const params = new URLSearchParams();
            if (category !== 'All') {
                params.set('category', category);
            }
            if (query) {
                params.set('q', query);
            }
            if (options.brand) {
                params.set('brand', options.brand);
            }
            if (options.focus) {
                params.set('focus', options.focus);
            }
            const search = params.toString();
            const path = search ? `/products?${search}` : '/products';
            if (visit) visit(path);
            else window.location.assign(path);
        },
        [visit],
    );

    const setCatalogueSearchHandler = useCallback(
        (handler: (() => void) | null) => {
            catalogueSearchHandlerRef.current = handler;
        },
        [],
    );

    const onSearchTrigger = useCallback(() => {
        if (catalogueSearchHandlerRef.current) {
            catalogueSearchHandlerRef.current();
            return;
        }
        browse('All', '', { focus: 'search' });
    }, [browse]);

    const openWishlist = useCallback(() => setWishlistOpen(true), []);
    const closeWishlist = useCallback(() => setWishlistOpen(false), []);
    const openBag = useCallback(() => {
        requestBagRefresh();
        setBagOpen(true);
    }, [requestBagRefresh]);
    const closeBag = useCallback(() => setBagOpen(false), []);

    const openInfo = useCallback((kind: 'privacy' | 'policies') => {
        setInfoModal({ kind });
    }, []);

    const closeInfo = useCallback(() => setInfoModal(null), []);

    const bagCount = useMemo(
        () => bag.reduce((sum, item) => sum + item.quantity, 0),
        [bag],
    );

    const value = useMemo<StorefrontContextValue>(
        () => ({
            readOnly,
            bag,
            bagCount,
            bagQuote,
            bagChecking,
            bagQuoteFailed,
            refreshBag,
            changingCountry,
            setChangingCountry,
            shoppingProducts,
            productsById,
            wishes,
            wishlistOpen,
            bagOpen,
            infoModal,
            toastMessage,
            searchInputRef,
            onSearchTrigger,
            setCatalogueSearchHandler,
            addToBag,
            updateQuantity,
            removeFromBag,
            removePurchasedItems,
            toggleWish,
            openWishlist,
            closeWishlist,
            openBag,
            closeBag,
            catalogue,
            currency: catalogue?.currency ?? currency,
            catalogueError,
            retryCatalogue,
            openInfo,
            closeInfo,
            browse,
        }),
        [
            readOnly,
            bag,
            bagCount,
            bagQuote,
            bagChecking,
            bagQuoteFailed,
            refreshBag,
            changingCountry,
            shoppingProducts,
            productsById,
            wishes,
            wishlistOpen,
            bagOpen,
            infoModal,
            toastMessage,
            onSearchTrigger,
            setCatalogueSearchHandler,
            addToBag,
            updateQuantity,
            removeFromBag,
            removePurchasedItems,
            toggleWish,
            openWishlist,
            closeWishlist,
            openBag,
            closeBag,
            catalogue,
            currency,
            catalogueError,
            retryCatalogue,
            openInfo,
            closeInfo,
            browse,
        ],
    );

    return (
        <StorefrontContext.Provider value={value}>
            {children}
        </StorefrontContext.Provider>
    );
}

export function useStorefront(): StorefrontContextValue {
    const context = useContext(StorefrontContext);
    if (!context) {
        throw new Error(
            'useStorefront must be used within a StorefrontProvider',
        );
    }
    return context;
}
