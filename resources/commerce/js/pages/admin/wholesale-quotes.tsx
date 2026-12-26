import { Head, Link, router, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Textarea } from '@ui-sdk/react/textarea';
import { Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

type Summary = {
    reference: string;
    company: string;
    email: string;
    country: string;
    createdAt: string;
    sentAt: string | null;
};

type Quote = Summary & {
    destination: string | null;
    items: {
        sku: string;
        name: string;
        pack: string;
        weight: string;
        cartons: number;
    }[];
    reply: string | null;
};

type Props = {
    search: string;
    selected: Quote | null;
    mailAvailable: boolean;
    quotes: {
        data: Summary[];
        next_page_url: string | null;
        prev_page_url: string | null;
    };
};

const dates = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const input = 'admin-glass-input min-h-11 w-full rounded-xl px-3 py-2 text-sm';
const action =
    'admin-btn-primary min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60';

export default function WholesaleQuotes({
    quotes,
    search,
    selected,
    mailAvailable,
}: Props) {
    const [query, setQuery] = useState(search);

    function searchQuotes(event: FormEvent) {
        event.preventDefault();
        router.get(
            '/admin/wholesale-quotes',
            { search: query },
            { preserveState: true },
        );
    }

    return (
        <>
            <Head title="Wholesale quotes" />
            <div className="grid gap-4">
                <section className="admin-glass-card flex flex-wrap items-center justify-between gap-3 p-4">
                    <h1 className="text-lg font-medium text-admin-ink">
                        Wholesale quotes
                    </h1>
                    <form
                        className="flex max-w-full gap-2"
                        onSubmit={searchQuotes}
                    >
                        <Field name="search" className="min-w-0">
                            <FieldLabel className="sr-only">
                                Search wholesale quotes
                            </FieldLabel>
                            <Input
                                className={input}
                                type="search"
                                placeholder="Company, email or reference…"
                                autoComplete="off"
                                value={query}
                                onValueChange={setQuery}
                            />
                        </Field>
                        <Button
                            type="submit"
                            className="admin-glass-pill inline-grid min-h-11 min-w-11 place-items-center rounded-xl"
                            aria-label="Search"
                        >
                            <Search className="size-4" aria-hidden="true" />
                        </Button>
                    </form>
                </section>
                <div className="grid items-start gap-4 lg:grid-cols-[minmax(250px,1fr)_minmax(0,1.6fr)]">
                    <section
                        className="admin-glass-card min-w-0 overflow-hidden"
                        aria-label="Quote requests"
                    >
                        {quotes.data.length === 0 && (
                            <p className="p-4 text-sm text-admin-muted">
                                No quote requests match this view.
                            </p>
                        )}
                        <ul className="divide-y divide-admin-line">
                            {quotes.data.map((quote) => {
                                const params = new URLSearchParams();
                                if (search) params.set('search', search);
                                params.set('quote', quote.reference);
                                return (
                                    <li key={quote.reference}>
                                        <Link
                                            href={`/admin/wholesale-quotes?${params}#wholesale-request`}
                                            aria-current={
                                                selected?.reference ===
                                                quote.reference
                                                    ? 'true'
                                                    : undefined
                                            }
                                            className="block px-4 py-3 text-sm focus-visible:outline-offset-[-3px] hover:bg-admin-selected/50 aria-[current=true]:bg-admin-selected aria-[current=true]:text-admin-on-selected"
                                        >
                                            <span className="flex flex-wrap justify-between gap-x-4">
                                                <strong className="wrap-anywhere">
                                                    {quote.company}
                                                </strong>
                                                <span>
                                                    {quote.sentAt
                                                        ? 'Emailed'
                                                        : 'Awaiting reply'}
                                                </span>
                                            </span>
                                            <span className="mt-1 block wrap-anywhere">
                                                {quote.country} · {quote.email}
                                            </span>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                        {(quotes.prev_page_url || quotes.next_page_url) && (
                            <nav
                                aria-label="Quote pages"
                                className="flex justify-between gap-2 border-t border-admin-line p-3 text-sm"
                            >
                                {quotes.prev_page_url && (
                                    <Link
                                        className="underline"
                                        href={quotes.prev_page_url}
                                    >
                                        Previous
                                    </Link>
                                )}
                                {quotes.next_page_url && (
                                    <Link
                                        className="ml-auto underline"
                                        href={quotes.next_page_url}
                                    >
                                        Next
                                    </Link>
                                )}
                            </nav>
                        )}
                    </section>
                    {selected ? (
                        <QuoteDetails
                            key={selected.reference}
                            quote={selected}
                            mailAvailable={mailAvailable}
                        />
                    ) : (
                        <section className="admin-glass-card p-4 text-sm text-admin-muted">
                            Open a request to review its carton quantities and
                            prepare a quotation.
                        </section>
                    )}
                </div>
            </div>
        </>
    );
}

function QuoteDetails({
    quote,
    mailAvailable,
}: {
    quote: Quote;
    mailAvailable: boolean;
}) {
    const form = useForm({ quotation: '' });

    function send(event: FormEvent) {
        event.preventDefault();
        form.post(`/admin/wholesale-quotes/${quote.reference}/send`, {
            preserveScroll: true,
            onSuccess: () => toast.success('Quotation emailed.'),
        });
    }

    return (
        <section
            id="wholesale-request"
            className="admin-glass-card grid min-w-0 scroll-mt-20 gap-4 p-4 sm:p-5"
            aria-label="Selected quote request"
        >
            <div className="min-w-0">
                <h2 className="text-lg font-semibold wrap-anywhere">
                    {quote.company}
                </h2>
                <p className="mt-1 text-xs wrap-anywhere text-admin-muted">
                    Reference {quote.reference}
                </p>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                    <dt className="font-semibold">Delivery country</dt>
                    <dd>{quote.country}</dd>
                </div>
                <div>
                    <dt className="font-semibold">Buyer email</dt>
                    <dd className="wrap-anywhere">{quote.email}</dd>
                </div>
                {quote.destination && (
                    <div>
                        <dt className="font-semibold">Delivery city or area</dt>
                        <dd className="wrap-anywhere">{quote.destination}</dd>
                    </div>
                )}
                <div>
                    <dt className="font-semibold">Requested</dt>
                    <dd>
                        <time dateTime={quote.createdAt}>
                            {dates.format(new Date(quote.createdAt))}
                        </time>
                    </dd>
                </div>
            </dl>
            <div className="border-y border-admin-line py-3">
                <h3 className="mb-1 text-sm font-semibold">
                    Requested cartons
                </h3>
                <ul className="divide-y divide-admin-line">
                    {quote.items.map((item) => (
                        <li
                            key={item.sku}
                            className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2 text-sm"
                        >
                            <div className="min-w-0 wrap-anywhere">
                                <p className="font-medium">{item.name}</p>
                                <p className="text-admin-muted">
                                    {item.sku} · {item.pack} per carton
                                </p>
                            </div>
                            <p className="tabular-nums">
                                {item.cartons}{' '}
                                {item.cartons === 1 ? 'carton' : 'cartons'}
                            </p>
                        </li>
                    ))}
                </ul>
            </div>
            {quote.sentAt ? (
                <section className="grid gap-2 text-sm">
                    <h3 className="font-semibold">Quotation emailed</h3>
                    <p className="text-admin-muted">
                        <time dateTime={quote.sentAt}>
                            {dates.format(new Date(quote.sentAt))}
                        </time>
                    </p>
                    <p className="wrap-anywhere whitespace-pre-wrap">
                        {quote.reply}
                    </p>
                </section>
            ) : (
                <form className="grid gap-3" onSubmit={send}>
                    <Field
                        name="quotation"
                        invalid={Boolean(form.errors.quotation)}
                    >
                        <FieldLabel className="mb-1 block text-sm font-semibold">
                            Quotation to buyer
                        </FieldLabel>
                        <Textarea
                            className={input}
                            rows={6}
                            required
                            maxLength={10000}
                            value={form.data.quotation}
                            onValueChange={(value) =>
                                form.setData('quotation', value)
                            }
                        />
                        {form.errors.quotation && (
                            <FieldError
                                match
                                className="mt-1 block text-sm text-admin-danger"
                            >
                                {form.errors.quotation}
                            </FieldError>
                        )}
                    </Field>
                    {!mailAvailable && (
                        <p role="status" className="text-sm text-admin-muted">
                            Outgoing email needs to be configured before this
                            quotation can be sent.
                        </p>
                    )}
                    <Button
                        type="submit"
                        className={`${action} justify-self-start`}
                        disabled={!mailAvailable || form.processing}
                        data-agent-confirm="Emails the quotation to the buyer"
                    >
                        {form.processing ? 'Sending…' : 'Email quotation'}
                    </Button>
                </form>
            )}
        </section>
    );
}
