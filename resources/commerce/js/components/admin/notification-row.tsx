import { Link } from '@inertiajs/react';
import { Bell, Boxes, MessagesSquare, ShoppingBag } from 'lucide-react';

export type AdminNotification = {
    id: string;
    type: string;
    title: string;
    body: string;
    unread: boolean;
    createdAt: string | null;
};

const formatTime = new Intl.DateTimeFormat('en-QA', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Qatar',
});

export function NotificationRow({
    item,
    compact,
    onSelect,
}: {
    item: AdminNotification;
    compact?: boolean;
    onSelect?: () => void;
}) {
    const Icon =
        item.type === 'order_placed'
            ? ShoppingBag
            : item.type === 'low_stock'
              ? Boxes
              : item.type.startsWith('support_ticket_')
                ? MessagesSquare
                : Bell;

    return (
        <Link
            as="button"
            method="post"
            href={`/admin/notifications/${item.id}/open`}
            aria-label={`Open ${item.title}`}
            aria-description={item.unread ? 'Unread' : undefined}
            onClick={onSelect}
            data-compact={compact}
            className="admin-notification-row"
        >
            <span className="admin-notification-icon" data-type={item.type}>
                <Icon size={15} aria-hidden="true" />
            </span>
            <span className="admin-notification-copy">
                <strong>{item.title}</strong>
                <small>{item.body}</small>
            </span>
            {item.createdAt && (
                <time dateTime={item.createdAt}>
                    {formatTime.format(new Date(item.createdAt))}
                </time>
            )}
            {item.unread && (
                <span className="admin-notification-dot" aria-hidden="true" />
            )}
        </Link>
    );
}
