export type TicketStatus = 'pending' | 'open' | 'resolved';

export type SupportMessage = {
    id: number;
    body: string;
    fromAdmin: boolean;
    sentAt: string | null;
};

export type MessagePage = { messages: SupportMessage[]; before: number | null };

type TicketSummary = {
    id: number;
    subject: string;
    orderNumber: string;
    customer: string | null;
    status: TicketStatus;
    updatedAt: string | null;
};

export type TicketDetail = TicketSummary & {
    thread: MessagePage;
    acceptedAt: string | null;
    resolvedAt: string | null;
};

export type WorkspaceProps = {
    filters: { status: TicketStatus | null; search: string };
    tickets: {
        data: (TicketSummary & { preview: string })[];
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    ticket: TicketDetail | null;
    hasTickets?: boolean;
};

export const statusLabels: Record<TicketStatus, string> = {
    pending: 'Awaiting acceptance',
    open: 'Open',
    resolved: 'Resolved',
};

export const waitingForSupport = 'Waiting for support';

export const shortDate = new Intl.DateTimeFormat('en-QA', {
    dateStyle: 'medium',
    timeZone: 'Asia/Qatar',
});

export function TicketStatusLabel({
    status,
    admin,
}: {
    status: TicketStatus;
    admin: boolean;
}) {
    return (
        <span className="support-status" data-status={status}>
            {!admin && status === 'pending'
                ? waitingForSupport
                : statusLabels[status]}
        </span>
    );
}
