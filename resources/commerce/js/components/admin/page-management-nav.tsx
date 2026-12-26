import { AdminTooltipContent } from '@/components/admin/admin-tooltip';
import { Link } from '@inertiajs/react';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu';
import {
    ChevronDown,
    FilePenLine,
    GalleryHorizontalEnd,
    PanelsTopLeft,
    SquareMenu,
    Store,
} from 'lucide-react';
import { Tooltip, TooltipTrigger } from '@/components/ui/tooltip';

const pages = [
    {
        label: 'Home page',
        href: '/admin/page-management/home',
        icon: GalleryHorizontalEnd,
    },
    {
        label: 'Navbar',
        href: '/admin/page-management/navigation',
        icon: FilePenLine,
    },
    { label: 'Mega menu', href: '/admin/mega-menu', icon: SquareMenu },
    { label: 'Shop All', href: '/admin/page-management/shop', icon: Store },
];

const activeClass = 'bg-admin-selected text-admin-on-selected';
const inactiveClass =
    'text-admin-muted hover:bg-admin-ink/10 hover:text-admin-ink';

export function PageManagementNav({
    pathname,
    onNavigate,
}: {
    pathname: string;
    onNavigate?: () => void;
}) {
    const active = pages.some(({ href }) => href === pathname);
    const navLinks = pages.map(({ label, href, icon: Icon }) => {
        const current = pathname === href;
        const className = `flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm ${current ? activeClass : inactiveClass}`;
        const text = (
            <>
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {label}
            </>
        );

        return onNavigate ? (
            <Link
                key={href}
                href={href}
                className={className}
                onClick={onNavigate}
                aria-current={current ? 'page' : undefined}
            >
                {text}
            </Link>
        ) : (
            <MenuItem
                key={href}
                label={label}
                render={
                    <Link
                        href={href}
                        aria-current={current ? 'page' : undefined}
                    />
                }
                className={`admin-popover-row ${current ? activeClass : inactiveClass}`}
            >
                {text}
            </MenuItem>
        );
    });

    if (onNavigate) {
        return (
            <details open={active} className="group">
                <summary
                    className={`flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-3 text-sm [&::-webkit-details-marker]:hidden ${active ? activeClass : inactiveClass}`}
                >
                    <PanelsTopLeft className="size-4" aria-hidden="true" />
                    Page management
                    <ChevronDown
                        className="ms-auto size-4 group-open:rotate-180"
                        aria-hidden="true"
                    />
                </summary>
                <div className="border-admin-line ms-5 mt-1 space-y-1 border-s ps-2">
                    {navLinks}
                </div>
            </details>
        );
    }

    return (
        <Menu modal={false}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <MenuTrigger
                        aria-label="Page management"
                        data-admin-active={active}
                        className={`flex shrink-0 items-center justify-center ${active ? `size-11 rounded-[15px] ${activeClass}` : `size-9 rounded-xl ${inactiveClass}`}`}
                    >
                        <PanelsTopLeft
                            className="size-[19px]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                        />
                    </MenuTrigger>
                </TooltipTrigger>
                <AdminTooltipContent side="right">
                    Page management
                </AdminTooltipContent>
            </Tooltip>
            <MenuContent
                side="right"
                align="start"
                sideOffset={12}
                className="admin-glass-popover admin-navigation-popover"
                aria-label="Page management"
            >
                {navLinks}
            </MenuContent>
        </Menu>
    );
}
