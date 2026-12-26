import { AdminAccountMenu } from '@/components/admin/admin-account-menu';
import { AdminNavigationRail } from '@/components/admin/admin-navigation-rail';
import { AdminTooltipContent } from '@/components/admin/admin-tooltip';
import { ChoiceDropdown, type Choice } from '@/components/choice-dropdown';
import { Link, router, usePage } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import {
    BadgePercent,
    Bot,
    Boxes,
    Calculator,
    ChartNoAxesCombined,
    CreditCard,
    Eclipse,
    Globe,
    Home,
    Layers,
    Mail,
    LayoutGrid,
    LibraryBig,
    Menu,
    MessagesSquare,
    Moon,
    Package,
    PackageCheck,
    PackageOpen,
    Palette,
    PanelsTopLeft,
    Plus,
    Power,
    ReceiptText,
    RotateCcw,
    Route,
    ShoppingBag,
    Sparkles,
    Sun,
    Tag,
    Truck,
    UserRound,
    Users,
    Warehouse,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { GlassThemeSettings } from '@/components/admin/glass-theme-settings';
import { AdminBrand } from '@/components/admin/admin-brand';
import { AdminCountBadge } from '@/components/admin/count-badge';
import { NotificationPopover } from '@/components/admin/notification-popover';
import { PageManagementNav } from '@/components/admin/page-management-nav';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from '@/components/ui/sheet';
import { Tooltip, TooltipTrigger } from '@/components/ui/tooltip';
import { useAdminCounts, type AdminCounts } from '@/hooks/use-admin-counts';
import { useInitials } from '@/hooks/use-initials';
import {
    transitionAdminTheme,
    useAdminPageMotion,
} from '@/hooks/use-admin-motion';
import { useAdminTheme, type AdminTheme } from '@/hooks/use-admin-theme';

type AdminUser = {
    id: number;
    name: string;
    email: string;
    is_active: boolean;
    avatar_url?: string | null;
};

type AdminPageProps = {
    adminCounts?: AdminCounts | null;
    adminWarehouse?: { value: string; options: Choice[] } | null;
    adminPushPublicKey?: string | null;
    errors?: { warehouse?: string };
    auth?: {
        admin?: AdminUser | null;
    };
    stats?: {
        lowStockCount?: number;
        expiringSoonCount?: number;
    };
};

type NavItem = {
    key: string;
    label: string;
    href: string;
    icon: typeof Home;
    badge?: number;
    countLabel?: string;
    showZero?: boolean;
};

const themeOptions: {
    key: AdminTheme;
    label: string;
    icon: typeof Sparkles;
}[] = [
    { key: 'spectrum', label: 'Spectrum theme', icon: Palette },
    { key: 'glass', label: 'Glass theme', icon: Sparkles },
    { key: 'light', label: 'Light theme', icon: Sun },
    { key: 'dark', label: 'Dark theme', icon: Moon },
    { key: 'midnight', label: 'Midnight theme', icon: Eclipse },
];

const settingsItems: NavItem[] = [
    {
        key: 'chatbot',
        label: 'Chatbot Settings',
        href: '/admin/chatbot',
        icon: Bot,
    },
    {
        key: 'countries',
        label: 'Countries & warehouses',
        href: '/admin/countries',
        icon: Globe,
    },
    {
        key: 'delivery-settings',
        label: 'Delivery settings',
        href: '/admin/delivery-settings',
        icon: Route,
    },
    {
        key: 'checkout-settings',
        label: 'Checkout settings',
        href: '/admin/checkout-settings',
        icon: CreditCard,
    },
    {
        key: 'offers',
        label: 'Offers',
        href: '/admin/offers',
        icon: BadgePercent,
    },
    {
        key: 'tax-settings',
        label: 'Tax settings',
        href: '/admin/tax-settings',
        icon: Calculator,
    },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
    const { props, url } = usePage<AdminPageProps>();
    const pathname = url.split('?')[0];
    const counts = useAdminCounts(
        props.adminCounts,
        pathname !== '/admin' && pathname !== '/admin/notifications',
    );
    const admin = props.auth?.admin;
    const [mobileOpen, setMobileOpen] = useState(false);
    const [switchingWarehouse, setSwitchingWarehouse] = useState(false);
    const warehouse = props.adminWarehouse;
    const warehouseName = warehouse?.options.find(
        ({ value }) => value === warehouse.value,
    )?.label;
    const lastWarehouse = useRef(warehouse?.value);
    const warehouseError = props.errors?.warehouse;

    useEffect(() => {
        if (warehouseError) toast.error(warehouseError);
    }, [warehouseError]);

    useEffect(
        () =>
            router.on('navigate', ({ detail }) => {
                const selection = (detail.page.props as AdminPageProps).adminWarehouse;
                if (detail.type === 'history' && selection && selection.value !== lastWarehouse.current) {
                    router.reload();
                } else {
                    lastWarehouse.current = selection?.value;
                }
            }),
        [],
    );

    const switchWarehouse = (value: string) => {
        if (!value || value === warehouse?.value || switchingWarehouse) return;

        const showError = () => {
            toast.error('Couldn’t switch warehouses. Choose a warehouse and try again.');
            return false;
        };
        router.put(
            '/admin/warehouse-preference',
            { warehouse_id: value },
            {
                preserveScroll: true,
                preserveState: true,
                replace: true,
                onStart: () => setSwitchingWarehouse(true),
                onSuccess: ({ props: updatedProps }) => {
                    lastWarehouse.current = (updatedProps as AdminPageProps).adminWarehouse?.value;
                },
                onError: showError,
                onHttpException: showError,
                onNetworkError: showError,
                onFinish: () => setSwitchingWarehouse(false),
            },
        );
    };
    const themeSettings = useAdminTheme();
    const { theme, setTheme, glassStyle } = themeSettings;
    const mainRef = useRef<HTMLElement>(null);
    useAdminPageMotion(mainRef, pathname, theme);

    const alertCount =
        (props.stats?.lowStockCount ?? 0) +
        (props.stats?.expiringSoonCount ?? 0);

    const navItems: NavItem[] = [
        { key: 'dashboard', label: 'Overview', href: '/admin', icon: Home },
        {
            key: 'page-management',
            label: 'View storefront',
            href: '/admin/homepage',
            icon: PanelsTopLeft,
        },
        {
            key: 'products',
            label: 'Products & Variants',
            href: '/admin/products',
            icon: Package,
        },
        {
            key: 'wholesale-products',
            label: 'Wholesale products',
            href: '/admin/wholesale-products',
            icon: PackageOpen,
        },
        {
            key: 'brands',
            label: 'Brands',
            href: '/admin/brands',
            icon: Tag,
        },
        {
            key: 'categories',
            label: 'Categories',
            href: '/admin/categories',
            icon: LayoutGrid,
        },
        {
            key: 'collections',
            label: 'Collections',
            href: '/admin/collections',
            icon: Layers,
        },
        {
            key: 'inventory',
            label: 'Stocks & Batches',
            href: '/admin/inventory',
            icon: Boxes,
            badge: alertCount,
            countLabel: `${alertCount} inventory alerts`,
        },
        {
            key: 'orders',
            label: 'Orders',
            href: '/admin/orders',
            icon: ShoppingBag,
            badge: counts?.orders,
            countLabel: `${counts?.orders ?? 0} orders`,
            showZero: true,
        },
        {
            key: 'shipment',
            label: 'Pending shipment',
            href: '/admin/orders/pending-shipment',
            icon: PackageCheck,
            badge: counts?.pendingShipment,
            countLabel: `${counts?.pendingShipment ?? 0} pending shipment`,
            showZero: true,
        },
        {
            key: 'in-transit',
            label: 'In transit',
            href: '/admin/orders/in-transit',
            icon: Truck,
            badge: counts?.inTransit,
            countLabel: `${counts?.inTransit ?? 0} in transit`,
            showZero: true,
        },
        {
            key: 'returns',
            label: 'Returns',
            href: '/admin/orders/returns',
            icon: RotateCcw,
        },
        {
            key: 'transactions',
            label: 'Transactions',
            href: '/admin/transactions',
            icon: ReceiptText,
        },
        {
            key: 'support',
            label: 'Support inbox',
            href: '/admin/support',
            icon: MessagesSquare,
            badge: counts?.supportPending,
            countLabel: `${counts?.supportPending ?? 0} tickets awaiting acceptance`,
        },
        {
            key: 'wholesale-quotes',
            label: 'Wholesale quotes',
            href: '/admin/wholesale-quotes',
            icon: Mail,
        },
        {
            key: 'reports',
            label: 'Country reports',
            href: '/admin/reports',
            icon: ChartNoAxesCombined,
        },
        {
            key: 'customers',
            label: 'Customers',
            href: '/admin/customers',
            icon: Users,
        },
    ];

    const isItemActive = (item: NavItem) =>
        pathname === item.href ||
        (item.key !== 'dashboard' &&
            item.key !== 'orders' &&
            pathname.startsWith(`${item.href}/`));

    const handleLogout = () => {
        router.post('/admin/logout');
    };

    const initials = useInitials()(admin?.name ?? 'A');

    return (
        <div
            data-admin-theme={theme}
            style={glassStyle}
            className="admin relative h-dvh w-full overflow-hidden p-[10px]"
        >
            <a
                href="#admin-content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-admin-selected focus:px-4 focus:py-3 focus:text-admin-on-selected"
            >
                Skip to content
            </a>
            {/* Large 32px Rounded Translucent Container — 10px from every viewport edge */}
            <div className="admin-shell flex h-[calc(100dvh-20px)] w-full gap-(--admin-sidebar-gap) overflow-hidden p-4 [--admin-sidebar-gap:1rem] md:[--admin-sidebar-width:68px]">
                <AdminNavigationRail pathname={pathname} theme={theme}>
                    {[...navItems, ...settingsItems].map((item) => {
                        if (item.key === 'page-management') {
                            return (
                                <PageManagementNav
                                    key={item.key}
                                    pathname={pathname}
                                />
                            );
                        }
                        const Icon = item.icon;
                        const active = isItemActive(item);
                        return (
                            <Tooltip key={item.key}>
                                <TooltipTrigger asChild>
                                    <Link
                                        href={item.href}
                                        aria-label={item.label}
                                        aria-description={
                                            item.badge || item.showZero
                                                ? item.countLabel
                                                : undefined
                                        }
                                        aria-current={
                                            active ? 'page' : undefined
                                        }
                                        data-admin-active={active}
                                        data-admin-notification={
                                            (item.badge ?? 0) > 0 || undefined
                                        }
                                        className={`relative flex shrink-0 items-center justify-center motion-safe:transition-[transform,background-color,color] motion-safe:duration-150 motion-safe:active:scale-[0.96] ${
                                            active
                                                ? 'size-11 rounded-[15px] bg-admin-selected text-admin-on-selected'
                                                : 'size-9 rounded-xl text-admin-muted hover:bg-admin-ink/10 hover:text-admin-ink'
                                        }`}
                                    >
                                        <Icon
                                            aria-hidden="true"
                                            className="size-[19px]"
                                            strokeWidth={1.75}
                                        />
                                        <AdminCountBadge
                                            count={item.badge}
                                            showZero={item.showZero}
                                            className="absolute -top-0.5 -right-0.5"
                                        />
                                    </Link>
                                </TooltipTrigger>
                                <AdminTooltipContent side="right">
                                    {item.label}
                                </AdminTooltipContent>
                            </Tooltip>
                        );
                    })}

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                type="button"
                                onClick={handleLogout}
                                aria-label="Sign out"
                                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-admin-muted transition-colors hover:bg-admin-ink/10 hover:text-admin-ink"
                            >
                                <Power
                                    aria-hidden="true"
                                    className="size-[19px]"
                                    strokeWidth={1.75}
                                />
                            </Button>
                        </TooltipTrigger>
                        <AdminTooltipContent side="right">
                            Sign out
                        </AdminTooltipContent>
                    </Tooltip>
                </AdminNavigationRail>

                {/* Right Column: Fixed Header + Scrollable Content */}
                <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
                    <header className="relative grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-1 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] min-[1160px]:min-h-14">
                        <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2">
                            <Sheet
                                open={mobileOpen}
                                onOpenChange={setMobileOpen}
                            >
                                <SheetTrigger asChild>
                                    <button
                                        type="button"
                                        aria-label="Open navigation menu"
                                        className="admin-glass-pill flex size-10 shrink-0 items-center justify-center rounded-full text-admin-ink md:hidden"
                                    >
                                        <Menu
                                            aria-hidden="true"
                                            className="size-5"
                                        />
                                    </button>
                                </SheetTrigger>
                                <SheetContent
                                    side="left"
                                    className="admin-glass-dialog w-72 rounded-none rounded-r-[28px]"
                                >
                                    <SheetHeader>
                                        <SheetTitle className="text-left">
                                            <AdminBrand />
                                        </SheetTitle>
                                    </SheetHeader>
                                    <nav
                                        aria-label="Admin navigation"
                                        className="admin-nav mt-4 flex min-h-0 flex-col gap-1.5 overflow-y-auto p-1"
                                    >
                                        {[...navItems, ...settingsItems].map(
                                            (item) => {
                                                if (
                                                    item.key ===
                                                    'page-management'
                                                ) {
                                                    return (
                                                        <PageManagementNav
                                                            key={item.key}
                                                            pathname={pathname}
                                                            onNavigate={() =>
                                                                setMobileOpen(
                                                                    false,
                                                                )
                                                            }
                                                        />
                                                    );
                                                }
                                                const Icon = item.icon;
                                                const active =
                                                    isItemActive(item);
                                                return (
                                                    <Link
                                                        key={item.key}
                                                        href={item.href}
                                                        aria-description={
                                                            item.badge ||
                                                            item.showZero
                                                                ? item.countLabel
                                                                : undefined
                                                        }
                                                        aria-current={
                                                            active
                                                                ? 'page'
                                                                : undefined
                                                        }
                                                        onClick={() =>
                                                            setMobileOpen(false)
                                                        }
                                                        className={`flex shrink-0 items-center justify-between rounded-xl px-3 py-2.5 text-sm motion-safe:transition-colors ${
                                                            active
                                                                ? 'bg-admin-selected font-medium text-admin-on-selected'
                                                                : 'text-admin-muted hover:bg-admin-ink/10 hover:text-admin-ink'
                                                        }`}
                                                    >
                                                        <span className="flex items-center gap-3">
                                                            <Icon
                                                                aria-hidden="true"
                                                                className="size-4"
                                                            />
                                                            {item.label}
                                                        </span>
                                                        <AdminCountBadge
                                                            count={item.badge}
                                                            showZero={
                                                                item.showZero
                                                            }
                                                            className="ml-2"
                                                        />
                                                    </Link>
                                                );
                                            },
                                        )}
                                        <Link
                                            href="/admin/profile"
                                            aria-current={pathname === '/admin/profile' ? 'page' : undefined}
                                            onClick={() => setMobileOpen(false)}
                                            className="mt-4 flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm text-admin-ink hover:bg-admin-ink/10"
                                        >
                                            <UserRound aria-hidden="true" className="size-4" />
                                            My profile
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={handleLogout}
                                            className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-admin-danger hover:bg-admin-ink/10"
                                        >
                                            <Power className="size-4" />
                                            Sign out
                                        </button>
                                    </nav>
                                </SheetContent>
                            </Sheet>
                            {warehouse && (
                                <div className="min-w-0 max-w-56 flex-1 sm:flex-initial">
                                    <ChoiceDropdown
                                        label="Warehouse"
                                        value={warehouse.value}
                                        options={warehouse.options}
                                        onChange={switchWarehouse}
                                        placeholder="No warehouses"
                                        searchable={warehouse.options.length > 6}
                                        disabled={!warehouse.options.length}
                                        leadingIcon={
                                            <Warehouse aria-hidden="true" className="size-4 max-[359px]:hidden" />
                                        }
                                        className="admin-glass-pill min-h-11 touch-manipulation rounded-full px-3 text-sm font-medium text-admin-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-ink max-[359px]:gap-1.5 max-[359px]:px-2"
                                        popupClassName="admin-warehouse-popup"
                                    />
                                    <span role="status" className="sr-only">
                                        {switchingWarehouse
                                            ? 'Switching warehouse…'
                                            : warehouseName && 'Current warehouse: ' + warehouseName}
                                    </span>
                                </div>
                            )}
                        </div>

                        <Link
                            href="/admin"
                            aria-label="Meridian Alliance admin overview"
                            className="admin-header-brand col-start-2 row-start-1 inline-flex min-h-11 items-center rounded-lg px-1 hover:bg-admin-ink/5"
                        >
                            <AdminBrand />
                        </Link>

                        <div className="admin-header-tools col-span-full row-start-2 flex items-center justify-between gap-1 min-[375px]:gap-2 min-[1160px]:col-span-1 min-[1160px]:col-start-3 min-[1160px]:row-start-1 min-[1160px]:w-max min-[1160px]:justify-self-end sm:justify-end sm:gap-3">
                            {/* Theme Switcher Pill */}
                            <div
                                role="group"
                                aria-label="Admin theme switcher"
                                className="admin-glass-pill flex items-center rounded-full p-1 sm:gap-0.5"
                            >
                                {themeOptions.map((opt) => {
                                    const Icon = opt.icon;
                                    const active = theme === opt.key;
                                    return (
                                        <Tooltip key={opt.key}>
                                            <TooltipTrigger asChild>
                                                <button
                                                    type="button"
                                                    onClick={(event) => {
                                                        if (active) return;
                                                        const bounds =
                                                            event.currentTarget.getBoundingClientRect();
                                                        transitionAdminTheme(
                                                            () =>
                                                                setTheme(
                                                                    opt.key,
                                                                ),
                                                            event.detail
                                                                ? event.clientX
                                                                : bounds.left +
                                                                      bounds.width /
                                                                          2,
                                                            event.detail
                                                                ? event.clientY
                                                                : bounds.top +
                                                                      bounds.height /
                                                                          2,
                                                        );
                                                    }}
                                                    aria-label={opt.label}
                                                    aria-pressed={active}
                                                    className={`flex size-7 cursor-pointer items-center justify-center rounded-full transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.95] sm:size-8 ${
                                                        active
                                                            ? 'bg-admin-selected text-admin-on-selected shadow-sm'
                                                            : 'text-admin-muted hover:text-admin-ink'
                                                    }`}
                                                >
                                                    <Icon className="size-3.5" />
                                                </button>
                                            </TooltipTrigger>
                                            <AdminTooltipContent side="bottom">
                                                {opt.label}
                                            </AdminTooltipContent>
                                        </Tooltip>
                                    );
                                })}
                            </div>

                            {theme === 'glass' && (
                                <GlassThemeSettings settings={themeSettings} />
                            )}

                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Link
                                        href="/admin/products"
                                        aria-label="Manage Products"
                                        className="admin-icon-pill hidden size-10 items-center justify-center rounded-full border border-dashed border-admin-control text-admin-muted transition-colors hover:border-admin-muted hover:bg-admin-ink/10 hover:text-admin-ink min-[420px]:flex"
                                    >
                                        <Plus
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    </Link>
                                </TooltipTrigger>
                                <AdminTooltipContent side="bottom">
                                    Manage products
                                </AdminTooltipContent>
                            </Tooltip>

                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Link
                                        href="/admin/collections"
                                        aria-label="Collections"
                                        className="admin-icon-pill admin-glass-pill hidden size-10 items-center justify-center rounded-full text-admin-muted sm:flex"
                                    >
                                        <LibraryBig
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    </Link>
                                </TooltipTrigger>
                                <AdminTooltipContent side="bottom">
                                    Collections
                                </AdminTooltipContent>
                            </Tooltip>

                            <NotificationPopover
                                unreadCount={counts?.unread ?? 0}
                                publicKey={props.adminPushPublicKey ?? null}
                            />

                            <AdminAccountMenu
                                name={admin?.name ?? 'Admin account'}
                                email={admin?.email}
                                initials={initials}
                                avatarUrl={admin?.avatar_url}
                                onLogout={handleLogout}
                            />
                        </div>
                    </header>

                    {/* Scrollable Main Content */}
                    <main
                        ref={mainRef}
                        id="admin-content"
                        tabIndex={-1}
                        className="admin-content flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto pt-2 pr-0.5"
                    >
                        {children}
                    </main>
                </div>
            </div>
        </div>
    );
}
