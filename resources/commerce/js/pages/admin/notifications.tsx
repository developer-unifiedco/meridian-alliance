import { Form, Head, router, usePoll } from '@inertiajs/react';
import { Tabs } from '@ui-sdk/react/tabs';
import { Button } from '@ui-sdk/react/button';
import {
    AdminTab,
    AdminTabsList,
    AdminTabsPanel,
} from '@/components/admin/admin-tabs';
import {
    NotificationRow,
    type AdminNotification,
} from '@/components/admin/notification-row';
import {
    AdminPagination,
    type AdminPage,
} from '@/components/admin/admin-pagination';
import type { AdminCounts } from '@/hooks/use-admin-counts';
import { BrowserNotificationSettings } from '@/components/browser-notification-settings';

const filters = [
    { key: 'all', label: 'All', href: '/admin/notifications' },
    {
        key: 'unread',
        label: 'Unread',
        href: '/admin/notifications?filter=unread',
    },
    {
        key: 'support',
        label: 'Support',
        href: '/admin/notifications?filter=support',
    },
] as const;

export default function Notifications({
    notifications,
    adminCounts,
    adminPushPublicKey,
    filter,
}: {
    notifications: AdminPage<AdminNotification>;
    adminCounts: AdminCounts;
    adminPushPublicKey: string | null;
    filter: (typeof filters)[number]['key'];
}) {
    usePoll(10_000, { only: ['notifications', 'adminCounts'] });

    const unread = adminCounts.unread;

    return (
        <>
            <Head title="Notifications" />
            <section className="mx-auto w-full max-w-4xl">
                <header className="flex flex-wrap items-center justify-between gap-4 px-1 pt-3 pb-4 sm:px-2">
                    <div className="min-w-0">
                        <h1 className="text-xl font-semibold tracking-tight text-admin-ink">
                            Notifications
                        </h1>
                        <p
                            role="status"
                            className="mt-1 text-sm text-admin-muted tabular-nums"
                        >
                            {unread === 0
                                ? 'You’re all caught up'
                                : `${unread} unread`}
                        </p>
                    </div>
                    <Form
                        action="/admin/notifications/read-all"
                        method="post"
                        options={{ preserveScroll: true }}
                    >
                        {({ processing }) => (
                            <>
                                <input
                                    type="hidden"
                                    name="filter"
                                    value={filter}
                                />
                                <Button
                                    type="submit"
                                    disabled={!unread || processing}
                                    focusableWhenDisabled
                                    className="admin-glass-pill min-h-10 rounded-xl px-3 text-sm font-medium text-admin-ink enabled:hover:bg-admin-ink/10 aria-disabled:opacity-60"
                                >
                                    {processing
                                        ? 'Marking as read…'
                                        : 'Mark all as read'}
                                </Button>
                            </>
                        )}
                    </Form>
                </header>

                <div className="mb-4">
                    <BrowserNotificationSettings
                        publicKey={adminPushPublicKey}
                        admin
                    />
                </div>

                <Tabs
                    value={filter}
                    onValueChange={(value) => {
                        const choice = filters.find(
                            (item) => item.key === value,
                        );
                        if (choice && choice.key !== filter)
                            router.get(
                                choice.href,
                                {},
                                { preserveScroll: true, preserveState: true },
                            );
                    }}
                    className="admin-glass-card min-w-0 p-2 sm:p-3"
                >
                    <AdminTabsList
                        aria-label="Notification filters"
                        className="mb-2"
                    >
                        {filters.map((item) => (
                            <AdminTab key={item.key} value={item.key}>
                                {item.label}
                            </AdminTab>
                        ))}
                    </AdminTabsList>
                    <AdminTabsPanel value={filter}>
                        {notifications.data.length ? (
                            <ul
                                aria-label="Notifications"
                                className="divide-y divide-admin-line"
                            >
                                {notifications.data.map((item) => (
                                    <li key={item.id}>
                                        <NotificationRow item={item} />
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <div className="px-4 py-12 text-center text-sm text-admin-muted">
                                {filter === 'unread'
                                    ? 'No unread notifications.'
                                    : filter === 'support'
                                      ? 'New tickets and customer replies will appear here.'
                                      : 'Order, support, and inventory notifications will appear here.'}
                            </div>
                        )}

                        <AdminPagination
                            page={notifications}
                            label="Notification pages"
                        />
                    </AdminTabsPanel>
                </Tabs>
            </section>
        </>
    );
}
