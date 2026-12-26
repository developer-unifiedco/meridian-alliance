import { Link, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Textarea } from '@ui-sdk/react/textarea';
import { ArrowLeft, ArrowUp, Check, CircleCheck, Clock3 } from 'lucide-react';
import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type FormEvent,
} from 'react';
import {
    shortDate,
    TicketStatusLabel,
    type MessagePage,
    type TicketDetail,
} from './ticket';

const time = new Intl.DateTimeFormat('en-QA', {
    timeStyle: 'short',
    timeZone: 'Asia/Qatar',
});

export function SupportConversation({
    ticket,
    base,
    listUrl,
    admin,
}: {
    ticket: TicketDetail;
    base: string;
    listUrl: string;
    admin: boolean;
}) {
    const path = `${base}/${ticket.id}`;
    const [messages, setMessages] = useState(ticket.thread.messages);
    const [before, setBefore] = useState(ticket.thread.before);
    const [loadingEarlier, setLoadingEarlier] = useState(false);
    const [olderError, setOlderError] = useState('');
    const [confirmResolve, setConfirmResolve] = useState(false);
    const heading = useRef<HTMLHeadingElement>(null);
    const feed = useRef<HTMLDivElement>(null);
    const stickToEnd = useRef(true);
    const earlierHeight = useRef<number | null>(null);
    const actionTrigger = useRef<HTMLButtonElement>(null);
    const confirmButton = useRef<HTMLButtonElement>(null);
    const action = useForm<{ status?: string }>({});
    const reply = useForm({ message: '' });
    const newestId = messages.at(-1)?.id;

    useEffect(() => {
        setMessages((current) => {
            const lastId = current.at(-1)?.id ?? 0;
            const additions = ticket.thread.messages.filter(
                (item) => item.id > lastId,
            );
            return additions.length ? [...current, ...additions] : current;
        });
    }, [ticket.thread.messages]);

    useEffect(() => {
        heading.current?.focus({ preventScroll: true });
    }, []);

    useLayoutEffect(() => {
        if (feed.current && stickToEnd.current) {
            feed.current.scrollTop = feed.current.scrollHeight;
        }
    }, [newestId]);

    useLayoutEffect(() => {
        const node = feed.current;
        if (!node) return;

        const observer = new ResizeObserver(() => {
            if (stickToEnd.current) node.scrollTop = node.scrollHeight;
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    useLayoutEffect(() => {
        if (feed.current && earlierHeight.current !== null) {
            feed.current.scrollTop +=
                feed.current.scrollHeight - earlierHeight.current;
            earlierHeight.current = null;
        }
    }, [before]);

    useEffect(() => {
        if (ticket.status !== 'open') setConfirmResolve(false);
    }, [ticket.status]);

    function scrollFeed() {
        const node = feed.current;
        if (node)
            stickToEnd.current =
                node.scrollHeight - node.scrollTop - node.clientHeight < 75;
    }

    async function loadEarlier() {
        if (before === null || loadingEarlier) return;
        setLoadingEarlier(true);
        setOlderError('');
        try {
            const response = await fetch(`${path}/messages?before=${before}`, {
                headers: { Accept: 'application/json' },
                cache: 'no-store',
            });
            if (!response.ok) throw new Error();
            const older: MessagePage = await response.json();
            earlierHeight.current = feed.current?.scrollHeight ?? null;
            setMessages((current) => [...older.messages, ...current]);
            setBefore(older.before);
        } catch {
            setOlderError('Couldn’t load earlier messages. Try again.');
        } finally {
            setLoadingEarlier(false);
        }
    }

    function send(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (reply.processing || !reply.data.message.trim()) return;
        stickToEnd.current = true;
        reply.post(`${path}/messages`, {
            preserveScroll: true,
            onSuccess: () => reply.reset(),
        });
    }

    function updateStatus(change: 'accept' | 'resolve') {
        action.put(`${path}/${change}`, {
            preserveScroll: true,
            onSuccess: () => heading.current?.focus({ preventScroll: true }),
        });
    }

    function toggleResolve(open: boolean) {
        setConfirmResolve(open);
        requestAnimationFrame(() =>
            (open ? confirmButton.current : actionTrigger.current)?.focus(),
        );
    }

    return (
        <section
            className="support-conversation"
            aria-labelledby="support-conversation-heading"
        >
            <header className="support-thread-header">
                <Link href={listUrl} className="support-back">
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    {admin ? 'All tickets' : 'Back to tickets'}
                </Link>
                <div className="support-thread-details">
                    <div className="min-w-0">
                        <h2
                            id="support-conversation-heading"
                            ref={heading}
                            tabIndex={-1}
                        >
                            {ticket.subject}
                        </h2>
                        <p className="support-thread-meta">
                            <span>Ticket #{ticket.id}</span>
                            {ticket.customer && <span>{ticket.customer}</span>}
                            <Link
                                href={
                                    admin
                                        ? `/admin/orders?search=${encodeURIComponent(ticket.orderNumber)}`
                                        : `/my-orders/${encodeURIComponent(ticket.orderNumber)}`
                                }
                            >
                                {ticket.orderNumber}
                            </Link>
                        </p>
                    </div>
                    <div className="support-thread-actions">
                        <TicketStatusLabel status={ticket.status} admin={admin} />
                        {admin && ticket.status === 'open' && !confirmResolve && (
                            <Button
                                ref={actionTrigger}
                                type="button"
                                className="support-secondary"
                                onClick={() => toggleResolve(true)}
                            >
                                <Check aria-hidden="true" className="size-4" />
                                Resolve and close
                            </Button>
                        )}
                    </div>
                </div>
                {admin && ticket.status === 'open' && confirmResolve && (
                    <div className="support-resolve">
                        <p>
                            Close this ticket? The conversation will remain available to read.
                        </p>
                        <Button
                            ref={confirmButton}
                            type="button"
                            className="support-primary"
                            disabled={action.processing}
                            onClick={() => updateStatus('resolve')}
                        >
                            {action.processing ? 'Closing…' : 'Confirm resolution'}
                        </Button>
                        <Button
                            type="button"
                            className="support-secondary"
                            disabled={action.processing}
                            onClick={() => toggleResolve(false)}
                        >
                            Keep open
                        </Button>
                    </div>
                )}
                {ticket.status === 'open' && action.errors.status && (
                    <p className="support-error" role="alert">
                        {action.errors.status}
                    </p>
                )}
            </header>
            <div
                className="support-feed"
                ref={feed}
                onScroll={scrollFeed}
                tabIndex={0}
                aria-label="Conversation history"
            >
                {before !== null && (
                    <Button
                        className="support-secondary support-earlier"
                        type="button"
                        disabled={loadingEarlier}
                        onClick={() => void loadEarlier()}
                    >
                        {loadingEarlier ? 'Loading…' : 'Load earlier messages'}
                    </Button>
                )}
                {olderError && (
                    <p role="alert" className="support-error">
                        {olderError}
                    </p>
                )}
                <div role="log" aria-label="Messages">
                    <ol className="support-messages">
                        {messages.map((message, index) => {
                            const sentAt = message.sentAt
                                ? new Date(message.sentAt)
                                : null;
                            const previous = messages[index - 1]?.sentAt;
                            const date = sentAt
                                ? shortDate.format(sentAt)
                                : null;
                            const firstOfDay =
                                date &&
                                (!previous ||
                                    shortDate.format(new Date(previous)) !==
                                        date);
                            return (
                                <li
                                    key={message.id}
                                    className="support-message-row"
                                >
                                    {firstOfDay && (
                                        <p className="support-day">{date}</p>
                                    )}
                                    <div
                                        className="support-message"
                                        data-own={message.fromAdmin === admin}
                                    >
                                        <div className="support-message-meta">
                                            <strong>
                                                {message.fromAdmin === admin
                                                    ? 'You'
                                                    : message.fromAdmin
                                                      ? 'Support team'
                                                      : (ticket.customer ??
                                                        'Customer')}
                                            </strong>
                                            {sentAt && (
                                                <time
                                                    dateTime={sentAt.toISOString()}
                                                >
                                                    {time.format(sentAt)}
                                                </time>
                                            )}
                                        </div>
                                        <p>{message.body}</p>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </div>
            <footer className="support-thread-footer">
                {ticket.status !== 'open' && action.errors.status && (
                    <p className="support-error" role="alert">
                        {action.errors.status}
                    </p>
                )}
                {ticket.status === 'pending' && (
                    <div className="support-thread-notice">
                        <p>
                            <Clock3 aria-hidden="true" className="size-4" />{' '}
                            {admin
                                ? 'Accept this ticket to start the conversation.'
                                : 'You can reply once the support team accepts your ticket.'}
                        </p>
                        {admin && (
                            <Button
                                type="button"
                                className="support-primary"
                                disabled={action.processing}
                                onClick={() => updateStatus('accept')}
                            >
                                {action.processing
                                    ? 'Accepting…'
                                    : 'Accept ticket'}
                            </Button>
                        )}
                    </div>
                )}
                {ticket.status === 'open' && (
                    <>
                        <form onSubmit={send} className="support-composer">
                            <Field
                                name="message"
                                className="min-w-0"
                                invalid={Boolean(reply.errors.message)}
                            >
                                <FieldLabel className="sr-only">
                                    Message
                                </FieldLabel>
                                <Textarea
                                    value={reply.data.message}
                                    onValueChange={(message) =>
                                        reply.setData('message', message)
                                    }
                                    placeholder="Write a reply…"
                                    rows={2}
                                    maxLength={3000}
                                    disabled={reply.processing}
                                />
                                {reply.errors.message && (
                                    <FieldError match className="support-error">
                                        {reply.errors.message}
                                    </FieldError>
                                )}
                            </Field>
                            <Button
                                type="submit"
                                className="support-primary support-send"
                                disabled={
                                    reply.processing ||
                                    !reply.data.message.trim()
                                }
                            >
                                <ArrowUp
                                    aria-hidden="true"
                                    className="size-4"
                                />
                                <span>
                                    {reply.processing ? 'Sending…' : 'Send'}
                                </span>
                            </Button>
                        </form>
                    </>
                )}
                {ticket.status === 'resolved' && (
                    <div className="support-thread-notice">
                        <p>
                            <CircleCheck
                                aria-hidden="true"
                                className="size-4"
                            />{' '}
                            Resolved
                            {ticket.resolvedAt && (
                                <>
                                    {' '}
                                    on{' '}
                                    <time dateTime={ticket.resolvedAt}>
                                        {shortDate.format(
                                            new Date(ticket.resolvedAt),
                                        )}
                                    </time>
                                </>
                            )}
                            . This conversation is closed.
                        </p>
                    </div>
                )}
            </footer>
        </section>
    );
}
