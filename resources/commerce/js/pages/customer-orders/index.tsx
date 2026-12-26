import '../../../css/customer-orders.css';
import { Link } from '@inertiajs/react';
import { Bell, ChevronRight } from 'lucide-react';
import { CustomerAccountPage } from '@/components/storefront/customer-account-page';
import { OrderProductThumbnail } from '@/components/storefront/order-product-thumbnail';
import { useOrderUpdates } from '@/hooks/use-order-updates';
import { formatMoney } from '@/lib/money';

export type OrderSummary = {
    number: string;
    status: string;
    createdAt: string | null;
    total: string;
    currency: string;
};

type ListedOrder = OrderSummary & {
    itemsCount: number;
    previewItems: {
        id: number;
        name: string;
        image: string;
        variant_name: string;
        quantity: number;
    }[];
};

const dateFormat = new Intl.DateTimeFormat('en-QA', {
    dateStyle: 'medium',
    timeZone: 'Asia/Qatar',
});

export function orderDate(date: string) {
    return dateFormat.format(new Date(date));
}

function OrderCard({ order }: { order: ListedOrder }) {
    const [item] = order.previewItems;

    return (
        <Link
            href={`/my-orders/${encodeURIComponent(order.number)}`}
            className="meridian-order-card"
        >
            <div className="meridian-order-header">
                <div className="meridian-order-reference">
                    <h2 translate="no">{order.number}</h2>
                    {order.createdAt && (
                        <span className="meridian-order-date">
                            <span aria-hidden="true">·</span>
                            <time dateTime={order.createdAt}>{orderDate(order.createdAt)}</time>
                        </span>
                    )}
                </div>
                <span className="meridian-order-badge bg-nm-blush text-nm-berry">{order.status}</span>
            </div>
            <div className="meridian-order-body">
                {item && (
                    <OrderProductThumbnail
                        image={item.image}
                        name={item.name}
                        className="meridian-order-thumbnail"
                    />
                )}
                <div className="meridian-order-product">
                    {item && (
                        <div className="meridian-order-copy">
                            <p className="meridian-order-name">
                                {item.name}
                                {order.itemsCount > 1 && (
                                    <span className="meridian-order-more">
                                        +{order.itemsCount - 1} more
                                    </span>
                                )}
                            </p>
                            <p className="meridian-order-meta">
                                {item.variant_name && (
                                    <>
                                        {item.variant_name} <span aria-hidden="true">·</span>{' '}
                                    </>
                                )}
                                Qty {item.quantity}
                            </p>
                        </div>
                    )}
                    <span className="meridian-order-total">
                        {formatMoney(order.total, undefined, order.currency)}
                    </span>
                </div>
                <ChevronRight className="meridian-order-chevron" aria-hidden="true" />
            </div>
        </Link>
    );
}

export default function MyOrders({
    orders,
}: {
    orders: {
        data: ListedOrder[];
        prev_page_url: string | null;
        next_page_url: string | null;
    };
}) {
    useOrderUpdates('orders', 'unreadNotifications');
    return (
        <CustomerAccountPage
            active="orders"
            action={
                <Link className="meridian-orders-notifications" href="/my-notifications">
                    <Bell aria-hidden="true" />
                    Notifications
                </Link>
            }
        >
            <div className="meridian-orders">
                {orders.data.length > 0 ? (
                    <ul className="meridian-order-list" role="list">
                        {orders.data.map((order) => (
                            <li key={order.number}>
                                <OrderCard order={order} />
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="meridian-profile-card">
                        <p>You haven’t placed an order yet.</p>
                        <Link className="meridian-form-button justify-self-start" href="/products">
                            Shop products
                        </Link>
                    </div>
                )}
                {(orders.prev_page_url || orders.next_page_url) && (
                    <nav
                        className="mt-3 flex flex-wrap justify-between gap-3"
                        aria-label="Orders pages"
                    >
                        {orders.prev_page_url && (
                            <Link
                                className="text-link inline-flex min-h-11 items-center"
                                href={orders.prev_page_url}
                            >
                                Previous page
                            </Link>
                        )}
                        {orders.next_page_url && (
                            <Link
                                className="text-link ms-auto inline-flex min-h-11 items-center"
                                href={orders.next_page_url}
                            >
                                Next page
                            </Link>
                        )}
                    </nav>
                )}
            </div>
        </CustomerAccountPage>
    );
}
