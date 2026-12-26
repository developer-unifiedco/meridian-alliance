import { Link, router } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import {
    Popover,
    PopoverContent,
    PopoverTitle,
    PopoverTrigger,
} from '@ui-sdk/react/popover';
import { ArrowRight, Bell, ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AdminCountBadge } from '@/components/admin/count-badge';
import {
    NotificationRow,
    type AdminNotification,
} from '@/components/admin/notification-row';
import { useBrowserPush } from '@/hooks/use-browser-push';
import type { PushDeviceState } from '@/lib/browser-push';

const deviceStatus: Record<PushDeviceState['mode'], string> = {
    checking: 'Checking this device…',
    off: 'Off on this device',
    enabled: 'On for this device',
    blocked:
        'Notifications are blocked. Allow them in your browser settings, then reopen this panel.',
    unsupported:
        'Browser notifications are unavailable on this device or connection.',
    install:
        'On iPhone or iPad, open Share and choose Add to Home Screen. Turn on Open as Web App if shown, then open Meridian Alliance Admin from your Home Screen to enable alerts.',
    unavailable: 'Browser notifications aren’t set up yet.',
    conflict:
        'Another admin enabled alerts on this browser. Use a separate browser profile, or turn off alerts from that account first.',
    error: 'Couldn’t check notifications on this device.',
};

export function NotificationPopover({
    unreadCount,
    publicKey,
}: {
    unreadCount: number;
    publicKey: string | null;
}) {
    const [open, setOpen] = useState(false);
    const { state, pending, message, refresh, changeSubscription } =
        useBrowserPush(publicKey, undefined, open);
    const [recent, setRecent] = useState<AdminNotification[] | null>(null);
    const [recentError, setRecentError] = useState('');
    const [marking, setMarking] = useState(false);

    useEffect(() => {
        if (!open || marking) return;
        const request = new AbortController();
        void fetch('/admin/notifications', {
            headers: { Accept: 'application/json' },
            signal: request.signal,
        })
            .then(async (response) => {
                if (!response.ok)
                    throw new Error('Couldn’t load notifications.');
                const data = (await response.json()) as {
                    notifications: AdminNotification[];
                };
                if (!request.signal.aborted) setRecent(data.notifications);
            })
            .catch(() => {
                if (!request.signal.aborted)
                    setRecentError(
                        'Couldn’t load notifications. Reopen this menu to retry.',
                    );
            });
        return () => request.abort();
    }, [open, unreadCount, marking]);

    async function markAllRead() {
        setMarking(true);
        setRecentError('');
        try {
            const cookie = document.cookie
                .split('; ')
                .find((entry) => entry.startsWith('XSRF-TOKEN='));
            const token = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;
            const response = await fetch('/admin/notifications/read-all', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    ...(cookie
                        ? {
                              'X-XSRF-TOKEN': decodeURIComponent(
                                  cookie.slice('XSRF-TOKEN='.length),
                              ),
                          }
                        : { 'X-CSRF-TOKEN': token ?? '' }),
                },
            });
            if (!response.ok)
                throw new Error('Couldn’t mark notifications as read.');
            setRecent(
                (items) =>
                    items?.map((item) => ({ ...item, unread: false })) ?? null,
            );
            router.reload({ only: ['adminCounts'] });
        } catch {
            setRecentError('Couldn’t mark notifications as read. Try again.');
        } finally {
            setMarking(false);
        }
    }

    const isEnabled = state.mode === 'enabled';
    const canChange = isEnabled || state.mode === 'off';

    return (
        <Popover
            open={open}
            dismissible={!pending}
            onOpenChange={(next) => {
                if (pending) return;
                if (next) {
                    refresh();
                    setRecentError('');
                    setRecent(null);
                }
                setOpen(next);
            }}
        >
            <PopoverTrigger
                aria-label="Notifications"
                aria-description={
                    unreadCount ? `${unreadCount} unread` : undefined
                }
                className="admin-icon-pill admin-glass-pill relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-admin-muted"
            >
                <Bell aria-hidden="true" className="size-4" />
                <AdminCountBadge
                    count={unreadCount}
                    className="absolute -top-0.5 -right-0.5"
                />
            </PopoverTrigger>
            <PopoverContent
                align="end"
                sideOffset={10}
                collisionPadding={12}
                initialFocus="[data-inbox-link]"
                className="admin-glass-popover admin-notification-popover"
            >
                <div className="admin-popover-heading">
                    <PopoverTitle>Notifications</PopoverTitle>
                    <button
                        type="button"
                        className="admin-popover-link"
                        onClick={() => void markAllRead()}
                        disabled={!unreadCount || marking}
                    >
                        {marking ? 'Marking as read…' : 'Mark all as read'}
                    </button>
                </div>
                {recentError && (
                    <p className="admin-popover-message" role="alert">
                        {recentError}
                    </p>
                )}
                {recent?.length ? (
                    <ul
                        className="admin-notification-preview"
                        aria-label="Recent notifications"
                    >
                        {recent.map((item) => (
                            <li key={item.id}>
                                <NotificationRow
                                    item={item}
                                    compact
                                    onSelect={() => setOpen(false)}
                                />
                            </li>
                        ))}
                    </ul>
                ) : (
                    !recentError && (
                        <p className="admin-popover-message" role="status">
                            {recent
                                ? 'No notifications yet.'
                                : 'Loading notifications…'}
                        </p>
                    )
                )}
                <Link
                    data-inbox-link
                    href="/admin/notifications"
                    onClick={() => setOpen(false)}
                    className="admin-popover-footer"
                >
                    View notifications
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>

                <details className="admin-popover-device">
                    <summary className="admin-popover-row">
                        Browser alerts{' '}
                        <ChevronDown aria-hidden="true" size={14} />
                    </summary>
                    <div className="admin-popover-device-body">
                        <p className="mt-1 text-sm leading-5 text-admin-muted">
                            Get alerts on this device when the admin tab is
                            closed.
                        </p>
                        <p
                            role="status"
                            className="mt-2 text-sm leading-5 text-admin-ink"
                        >
                            {message ||
                                (pending === 'enabling'
                                    ? 'Enabling notifications…'
                                    : pending === 'disabling'
                                      ? 'Turning off notifications…'
                                      : deviceStatus[state.mode])}
                        </p>
                        {canChange && (
                            <Button
                                onClick={() => void changeSubscription()}
                                disabled={pending !== null}
                                pendingAnnouncement={
                                    isEnabled
                                        ? 'Turning off notifications'
                                        : 'Enabling notifications'
                                }
                                className={`mt-3 flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl px-3 text-sm font-semibold motion-safe:transition-[filter,transform] motion-safe:duration-150 motion-safe:active:scale-[0.98] ${isEnabled ? 'border border-admin-control text-admin-ink hover:bg-admin-ink/10' : 'bg-admin-accent text-admin-on-accent hover:brightness-95'}`}
                            >
                                {isEnabled
                                    ? 'Turn off notifications'
                                    : 'Enable notifications'}
                            </Button>
                        )}
                        {state.mode === 'error' && (
                            <Button
                                className="mt-2 min-h-11 cursor-pointer rounded-lg px-3 text-sm font-medium text-admin-ink underline underline-offset-4 hover:bg-admin-ink/10"
                                onClick={refresh}
                            >
                                Try again
                            </Button>
                        )}
                    </div>
                    <Link
                        href="/admin/inventory?filter=low_stock"
                        onClick={() => setOpen(false)}
                        className="admin-popover-row"
                    >
                        View inventory alerts{' '}
                        <ArrowRight aria-hidden="true" size={14} />
                    </Link>
                </details>
            </PopoverContent>
        </Popover>
    );
}
