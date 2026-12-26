import {
    Menu,
    MenuContent,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
} from '@ui-sdk/react/menu';
import {
    Bell,
    LogOut,
    MessagesSquare,
    Package,
    UserRound,
} from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { csrfHeaders } from '../../storefront/activity';

const accountLinks = [
    { href: '/my-profile', label: 'My profile', icon: UserRound },
    { href: '/my-orders', label: 'Orders', icon: Package },
    { href: '/my-notifications', label: 'Notifications', icon: Bell },
    { href: '/my-support', label: 'Support', icon: MessagesSquare },
];

export function CustomerMenu({
    row = false,
    unreadNotifications = 0,
    renderLink,
    onLogout,
}: {
    row?: boolean;
    unreadNotifications?: number;
    renderLink?: (href: string) => ReactElement;
    onLogout?: () => void;
}) {
    const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
    const [logoutError, setLogoutError] = useState('');
    const unreadLabel =
        unreadNotifications > 0
            ? `${unreadNotifications} unread notifications`
            : null;
    async function signOut() {
        if (onLogout) {
            onLogout();
            return;
        }

        setLogoutError('');
        try {
            const response = await fetch('/logout', {
                method: 'POST',
                headers: { Accept: 'application/json', ...csrfHeaders() },
            });
            if (!response.ok) throw new Error('Sign-out failed');
            window.location.assign('/');
        } catch (error) {
            setLogoutError('Couldn’t log out. Try again.');
            throw error;
        }
    }

    return (
        <Menu modal={false}>
            <MenuTrigger
                ref={setTrigger}
                className={row ? 'row customer-menu-row relative' : 'icon customer-menu-trigger relative'}
                aria-label={
                    unreadLabel
                        ? `Customer account, ${unreadLabel}`
                        : 'Customer account'
                }
            >
                {row && 'Account'}
                <span className="customer-menu-icon" aria-hidden="true">
                    <UserRound />
                    {unreadLabel && <span className="customer-menu-unread-dot" />}
                </span>
            </MenuTrigger>
            <MenuContent
                align="end"
                sideOffset={8}
                collisionPadding={12}
                className="customer-menu"
                container={trigger?.closest('dialog')}
                aria-label="Customer account"
            >
                {accountLinks.map(({ href, label, icon: Icon }) => (
                    <MenuItem
                        key={href}
                        value={href}
                        label={label}
                        render={renderLink?.(href) ?? <a href={href} />}
                        className="customer-menu-item"
                    >
                        <Icon aria-hidden="true" />
                        {label}
                        {href === '/my-notifications' &&
                            unreadNotifications > 0 && (
                                <span
                                    className="ms-auto text-nm-gold"
                                    aria-label={unreadLabel ?? undefined}
                                >
                                    {unreadNotifications}
                                </span>
                            )}
                    </MenuItem>
                ))}
                <MenuSeparator className="customer-menu-separator" />
                <MenuItem
                    label="Log out"
                    className="customer-menu-item"
                    render={<button type="button" />}
                    onSelect={signOut}
                >
                    <LogOut aria-hidden="true" />
                    Log out
                </MenuItem>
                {logoutError && <p role="status" className="customer-menu-error">{logoutError}</p>}
            </MenuContent>
        </Menu>
    );
}
