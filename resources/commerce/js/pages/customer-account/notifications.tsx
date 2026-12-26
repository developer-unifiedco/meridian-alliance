import { Form, Head, Link, usePoll } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { ArrowRight, MessagesSquare, Package } from 'lucide-react';
import { BrowserNotificationSettings } from '@/components/browser-notification-settings';

type Update = {
    id: string;
    type: 'customer_order_update' | 'customer_support_update';
    ticketId: number | null;
    orderNumber: string;
    title: string;
    body: string;
    unread: boolean;
    createdAt: string | null;
};

const dateFormat = new Intl.DateTimeFormat('en-QA', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Qatar',
});

const filters = [
    { value: 'all', label: 'All' },
    { value: 'unread', label: 'Unread' },
    { value: 'support', label: 'Support' },
    { value: 'orders', label: 'Orders' },
] as const;

const empty: Record<(typeof filters)[number]['value'], string> = {
    all: 'Order and support updates will appear here.',
    unread: 'You have no unread notifications.',
    support: 'Support ticket updates will appear here.',
    orders: 'Order updates will appear here.',
};

export default function CustomerNotifications({
    updates,
    unread,
    filter,
    legacy,
    pushPublicKey,
}: {
    updates: {
        data: Update[];
        next_page_url: string | null;
        prev_page_url: string | null;
    };
    unread: number;
    filter: (typeof filters)[number]['value'];
    legacy: boolean;
    pushPublicKey: string | null;
}) {
    usePoll(15_000, { only: ['updates', 'unread', 'unreadNotifications'] });
    const title = legacy ? 'Order updates' : 'Notifications';
    const path = legacy ? '/my-order-updates' : '/my-notifications';

    return (
        <main id="main" tabIndex={-1} className="wrap py-8 sm:py-12">
            <Head title={title} />
            <div className="mx-auto max-w-3xl">
                {legacy && (
                    <Link
                        className="text-link mb-3 inline-flex min-h-11 items-center"
                        href="/my-notifications"
                    >
                        All notifications
                    </Link>
                )}
                <header className="mb-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
                    <div>
                        <h1 className="[font-family:Georgia,serif]! text-3xl sm:text-4xl">
                            {title}
                        </h1>
                        <p
                            role="status"
                            className="mt-2 text-sm text-nm-muted tabular-nums"
                        >
                            {unread
                                ? `${unread} unread`
                                : 'You’re all caught up'}
                        </p>
                    </div>
                    {unread > 0 && (
                        <Form
                            action={`${path}/read-all`}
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
                                        className="text-link min-h-11 disabled:opacity-60"
                                        disabled={processing}
                                    >
                                        {processing
                                            ? 'Marking as read…'
                                            : 'Mark all as read'}
                                    </Button>
                                </>
                            )}
                        </Form>
                    )}
                </header>
                <div className="mb-5">
                    <BrowserNotificationSettings publicKey={pushPublicKey} />
                </div>
                {!legacy && (
                    <nav
                        className="mb-2 flex flex-wrap items-center gap-1.5"
                        aria-label="Notification filters"
                    >
                        {filters.map(({ value, label }) => (
                            <Link
                                key={value}
                                href={
                                    value === 'all'
                                        ? path
                                        : `${path}?filter=${value}`
                                }
                                preserveScroll
                                aria-current={
                                    value === filter ? 'page' : undefined
                                }
                                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-nm-muted hover:bg-nm-blush/50 aria-[current=page]:bg-nm-blush aria-[current=page]:font-semibold aria-[current=page]:text-nm-berry"
                            >
                                {label}
                            </Link>
                        ))}
                    </nav>
                )}

                {updates.data.length ? (
                    <ul
                        aria-label={title}
                        className="divide-y divide-nm-line rounded-xl border border-nm-line bg-nm-paper"
                    >
                        {updates.data.map((update) => {
                            const support =
                                update.type === 'customer_support_update';
                            const Icon = support ? MessagesSquare : Package;
                            const reference = support
                                ? `Ticket #${update.ticketId}`
                                : update.orderNumber;

                            return (
                                <li key={update.id}>
                                    <Form
                                        action={`${path}/${update.id}/open`}
                                        method="post"
                                    >
                                        {({ processing }) => (
                                            <Button
                                                type="submit"
                                                className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-lg p-4 text-start hover:bg-nm-blush/55 sm:px-5"
                                                disabled={processing}
                                                aria-label={`${update.title} · ${reference}${update.unread ? ', unread' : ''}`}
                                            >
                                                <span
                                                    className={`relative grid size-9 place-items-center rounded-lg border border-nm-line ${update.unread ? 'bg-nm-blush text-nm-berry' : 'text-nm-muted'}`}
                                                >
                                                    <Icon
                                                        className="size-4"
                                                        aria-hidden="true"
                                                    />
                                                    {update.unread && (
                                                        <span
                                                            className="absolute end-0 top-0 size-2 rounded-full bg-nm-gold"
                                                            aria-hidden="true"
                                                        />
                                                    )}
                                                </span>
                                                <span className="grid gap-1 wrap-anywhere">
                                                    <strong className="text-sm font-semibold">
                                                        {update.title}
                                                    </strong>
                                                    <span className="text-sm text-nm-muted">
                                                        {update.body}
                                                    </span>
                                                    <span className="flex flex-wrap gap-x-3 text-xs text-nm-muted">
                                                        <span>{reference}</span>
                                                        {update.createdAt && (
                                                            <time
                                                                dateTime={
                                                                    update.createdAt
                                                                }
                                                            >
                                                                {dateFormat.format(
                                                                    new Date(
                                                                        update.createdAt,
                                                                    ),
                                                                )}
                                                            </time>
                                                        )}
                                                    </span>
                                                </span>
                                                <ArrowRight
                                                    aria-hidden="true"
                                                    className="mt-2 size-4 text-nm-muted"
                                                />
                                            </Button>
                                        )}
                                    </Form>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <p className="rounded-xl border border-nm-line bg-nm-paper p-5 text-sm text-nm-muted">
                        {legacy ? empty.orders : empty[filter]}
                    </p>
                )}

                {(updates.prev_page_url || updates.next_page_url) && (
                    <nav
                        aria-label="Notification pages"
                        className="mt-3 flex justify-between gap-4"
                    >
                        {updates.prev_page_url && (
                            <Link
                                className="text-link inline-flex min-h-11 items-center"
                                href={updates.prev_page_url}
                            >
                                Newer
                            </Link>
                        )}
                        {updates.next_page_url && (
                            <Link
                                className="text-link ms-auto inline-flex min-h-11 items-center"
                                href={updates.next_page_url}
                            >
                                Older
                            </Link>
                        )}
                    </nav>
                )}
            </div>
        </main>
    );
}
