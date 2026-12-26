import { Head, Link, router, usePage, usePoll } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import {
    ArrowLeft,
    ArrowRight,
    MessagesSquare,
    Plus,
    Search,
    Ticket,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CustomerAccountPage } from '@/components/storefront/customer-account-page';
import { SupportConversation } from './conversation';
import {
    shortDate,
    TicketStatusLabel,
    waitingForSupport,
    type TicketStatus,
    type WorkspaceProps,
} from './ticket';

const statuses: { label: string; value: TicketStatus | null }[] = [
    { label: 'All', value: null },
    { label: 'Waiting', value: 'pending' },
    { label: 'Open', value: 'open' },
    { label: 'Resolved', value: 'resolved' },
];

function InboxSearch({
    path,
    filters,
}: {
    path: string;
    filters: WorkspaceProps['filters'];
}) {
    const [search, setSearch] = useState(filters.search);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        router.get(path, {
            ...(search.trim() ? { search: search.trim() } : {}),
            ...(filters.status ? { status: filters.status } : {}),
        });
    }

    return (
        <form onSubmit={submit} role="search" className="support-search">
            <Input
                value={search}
                onValueChange={setSearch}
                name="search"
                type="search"
                aria-label="Search tickets"
                placeholder="Search subject or order…"
                maxLength={120}
                autoComplete="off"
            />
            <Button
                type="submit"
                aria-label="Search"
                className="support-search-button"
            >
                <Search aria-hidden="true" className="size-4" />
            </Button>
        </form>
    );
}

function NewTicketLink() {
    return (
        <Link className="support-primary support-new" href="/my-support/new">
            <Plus aria-hidden="true" className="size-4" />
            New ticket
        </Link>
    );
}

export function SupportWorkspace({
    admin,
    ticket,
    tickets,
    filters,
    hasTickets,
}: WorkspaceProps & { admin: boolean }) {
    const base = admin ? '/admin/support' : '/my-support';
    const { flash } = usePage();
    const selectedFilter = new URLSearchParams();
    if (filters.status) selectedFilter.set('status', filters.status);
    if (filters.search) selectedFilter.set('search', filters.search);
    const suffix = selectedFilter.size ? `?${selectedFilter}` : '';

    usePoll(5000, {
        only: [
            'tickets',
            'ticket',
            ...(admin ? [] : ['hasTickets', 'unreadNotifications']),
        ],
    });

    const workspace = (
        <div className="support-workspace" data-ticket-open={Boolean(ticket)}>
            <aside className="support-inbox" aria-label="Support tickets">
                <div className="support-inbox-tools">
                    <InboxSearch
                        key={filters.search + (filters.status ?? '')}
                        path={base}
                        filters={filters}
                    />
                    <nav className="support-tabs" aria-label="Filter tickets">
                        {statuses.map(({ label, value }) => {
                            const next = new URLSearchParams();
                            if (filters.search)
                                next.set('search', filters.search);
                            if (value) next.set('status', value);
                            return (
                                <Link
                                    key={label}
                                    href={base + (next.size ? `?${next}` : '')}
                                    aria-current={
                                        value === filters.status
                                            ? 'page'
                                            : undefined
                                    }
                                >
                                    {!admin && value === 'pending'
                                        ? waitingForSupport
                                        : label}
                                </Link>
                            );
                        })}
                    </nav>
                </div>
                {tickets.data.length ? (
                    <ul className="support-ticket-list">
                        {tickets.data.map((item) => (
                            <li key={item.id}>
                                <Link
                                    href={`${base}/${item.id}${suffix}`}
                                    aria-current={
                                        ticket?.id === item.id
                                            ? 'page'
                                            : undefined
                                    }
                                    className="support-ticket"
                                >
                                    {admin && (
                                        <Ticket
                                            aria-hidden="true"
                                            className="support-ticket-icon"
                                        />
                                    )}
                                    <div className="support-ticket-content">
                                        <strong>{item.subject}</strong>
                                        {admin && (
                                            <p>
                                                {item.customer
                                                    ? `${item.customer} · `
                                                    : ''}
                                                {item.orderNumber}
                                            </p>
                                        )}
                                        {admin && item.preview && (
                                            <p className="support-preview">
                                                {item.preview}
                                            </p>
                                        )}
                                        <div className="support-ticket-meta">
                                            {!admin && (
                                                <bdi>{item.orderNumber}</bdi>
                                            )}
                                            <TicketStatusLabel
                                                status={item.status}
                                                admin={admin}
                                            />
                                            {admin && item.updatedAt && (
                                                <time dateTime={item.updatedAt}>
                                                    {shortDate.format(
                                                        new Date(
                                                            item.updatedAt,
                                                        ),
                                                    )}
                                                </time>
                                            )}
                                        </div>
                                    </div>
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="support-inbox-empty">
                        <p>
                            {suffix
                                ? 'No tickets match your filters.'
                                : 'No support tickets yet.'}
                        </p>
                    </div>
                )}
                {(tickets.prev_page_url || tickets.next_page_url) && (
                    <nav
                        className="support-pagination"
                        aria-label="Support ticket pages"
                    >
                        {tickets.prev_page_url && (
                            <Link href={tickets.prev_page_url}>
                                <ArrowLeft
                                    aria-hidden="true"
                                    className="size-4"
                                />{' '}
                                Previous
                            </Link>
                        )}
                        {tickets.next_page_url && (
                            <Link href={tickets.next_page_url}>
                                Next{' '}
                                <ArrowRight
                                    aria-hidden="true"
                                    className="size-4"
                                />
                            </Link>
                        )}
                    </nav>
                )}
            </aside>
            {ticket ? (
                <SupportConversation
                    key={ticket.id}
                    ticket={ticket}
                    admin={admin}
                    base={base}
                    listUrl={base + suffix}
                />
            ) : (
                <div className="support-placeholder">
                    <MessagesSquare aria-hidden="true" className="size-8" />
                    <p>
                        {admin && !tickets.data.length
                            ? 'New order support requests will appear here.'
                            : 'Select a ticket to view the conversation.'}
                    </p>
                </div>
            )}
        </div>
    );

    if (admin) {
        return (
            <div
                className="support-area support-admin"
                data-ticket-open={Boolean(ticket)}
            >
                <Head title="Support inbox" />
                <header className="support-heading">
                    <h1>Support inbox</h1>
                </header>
                {workspace}
            </div>
        );
    }

    const empty = !hasTickets && !ticket;
    return (
        <CustomerAccountPage
            active="support"
            className="support-area support-customer"
            action={!empty && <NewTicketLink />}
        >
            <div className="support-content">
                {ticket && flash.supportTicketCreated === true && (
                    <p role="status" className="support-confirmation">
                        Ticket submitted.
                    </p>
                )}
                {empty ? (
                    <section
                        className="support-empty"
                        aria-labelledby="support-empty-heading"
                    >
                        <MessagesSquare aria-hidden="true" className="size-8" />
                        <h2 id="support-empty-heading">
                            No support tickets yet
                        </h2>
                        <p>Need help with an order? Open a ticket.</p>
                        <NewTicketLink />
                    </section>
                ) : (
                    workspace
                )}
            </div>
        </CustomerAccountPage>
    );
}
