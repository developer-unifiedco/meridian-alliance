import { Link } from '@inertiajs/react';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu';
import { Power, Route, UserRound } from 'lucide-react';
import { AdminAvatar } from '@/components/admin/admin-avatar';
import { AdminTooltipContent } from '@/components/admin/admin-tooltip';
import { Tooltip, TooltipTrigger } from '@/components/ui/tooltip';

export function AdminAccountMenu({
    name,
    email,
    initials,
    avatarUrl,
    onLogout,
}: {
    name: string;
    email?: string;
    initials: string;
    avatarUrl?: string | null;
    onLogout: () => void;
}) {
    return (
        <Menu modal={false}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <MenuTrigger
                        className="admin-icon-pill admin-glass-pill admin-account-trigger relative hidden size-10 items-center justify-center rounded-full text-[13px] font-semibold min-[375px]:flex"
                        aria-label="Admin account"
                    >
                        <AdminAvatar src={avatarUrl} initials={initials} className="grid size-full place-items-center rounded-full" />
                        <span
                            className="admin-account-status"
                            aria-hidden="true"
                        />
                    </MenuTrigger>
                </TooltipTrigger>
                <AdminTooltipContent side="bottom">{name}</AdminTooltipContent>
            </Tooltip>
            <MenuContent
                align="end"
                sideOffset={10}
                aria-label="Admin account"
                className="admin-glass-popover admin-account-popover"
            >
                <div className="admin-account-summary" role="presentation">
                    <AdminAvatar src={avatarUrl} initials={initials} className="admin-account-avatar" />
                    <span>
                        <strong>{name}</strong>
                        {email && <small>{email}</small>}
                    </span>
                </div>
                <MenuItem
                    label="My profile"
                    render={<Link href="/admin/profile" />}
                    className="admin-popover-row"
                >
                    <UserRound size={15} aria-hidden="true" /> My profile
                </MenuItem>
                <MenuItem
                    label="Delivery settings"
                    render={<Link href="/admin/delivery-settings" />}
                    className="admin-popover-row"
                >
                    <Route size={15} aria-hidden="true" /> Delivery settings
                </MenuItem>
                <MenuItem
                    label="Sign out"
                    onClick={onLogout}
                    className="admin-popover-row admin-popover-danger"
                >
                    <Power size={15} aria-hidden="true" /> Sign out
                </MenuItem>
            </MenuContent>
        </Menu>
    );
}
