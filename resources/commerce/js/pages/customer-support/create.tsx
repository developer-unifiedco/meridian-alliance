import { Link, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import { Textarea } from '@ui-sdk/react/textarea';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { CustomerAccountPage } from '@/components/storefront/customer-account-page';
import { shortDate } from '@/components/support/ticket';
import { formatMoney } from '@/lib/money';

type SupportOrder = {
    number: string;
    createdAt: string | null;
    total: string;
    currency: string | null;
};

const requiredMessages = {
    order_number: 'Choose an order.',
    subject: 'Enter a subject.',
    message: 'Tell us what happened.',
};

type TicketField = keyof typeof requiredMessages;

export default function NewSupportTicket({
    selectedOrder,
    orders,
}: {
    selectedOrder: string | null;
    orders: SupportOrder[];
}) {
    const form = useForm({
        order_number: selectedOrder ?? '',
        subject: '',
        message: '',
    });
    const root = useRef<HTMLFormElement>(null);
    const [submissionError, setSubmissionError] = useState('');
    const [focusInvalid, setFocusInvalid] = useState(false);
    const options = orders.map((order) => {
        const date = order.createdAt
            ? shortDate.format(new Date(order.createdAt))
            : '';
        const total = formatMoney(order.total, undefined, order.currency);
        const detail = [date, total].filter(Boolean).join(' · ');
        return {
            value: order.number,
            label: `${order.number} · ${detail}`,
            detail,
        };
    });
    const ordersByNumber = new Map(
        options.map((order) => [order.value, order]),
    );
    const selected = ordersByNumber.get(form.data.order_number);

    useEffect(() => {
        if (!focusInvalid) return;
        root.current
            ?.querySelector<HTMLElement>('[aria-invalid="true"]')
            ?.focus();
        setFocusInvalid(false);
    }, [focusInvalid, form.errors]);

    function change(field: TicketField, value: string) {
        form.setData(field, value);
        form.clearErrors(field);
        setSubmissionError('');
    }

    function validateField(field: TicketField, next: EventTarget | null) {
        // Let submit validate these fields so a blur error cannot move the button during a click.
        if (next instanceof HTMLButtonElement && next.type === 'submit') return;
        if (!form.data[field].trim())
            form.setError(field, requiredMessages[field]);
    }

    function failed() {
        setSubmissionError('Couldn’t submit your ticket. Try again.');
        return false;
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (form.processing) return;

        setSubmissionError('');
        const missing = (Object.keys(requiredMessages) as TicketField[]).filter(
            (field) => !form.data[field].trim(),
        );
        if (missing.length) {
            form.setError(
                Object.fromEntries(
                    missing.map((field) => [field, requiredMessages[field]]),
                ),
            );
            setFocusInvalid(true);
            return;
        }

        form.clearErrors();
        form.post('/my-support', {
            preserveScroll: true,
            onError: () => setFocusInvalid(true),
            onHttpException: failed,
            onNetworkError: failed,
        });
    }

    return (
        <CustomerAccountPage
            active="support"
            title="New support ticket"
            className="support-area support-customer"
        >
            <div className="support-create">
                <Link href="/my-support" className="support-back">
                    <ArrowLeft aria-hidden="true" className="size-4" />
                    Back to customer support
                </Link>
                {orders.length ? (
                    <form
                        onSubmit={submit}
                        ref={root}
                        className="support-create-form"
                        aria-busy={form.processing}
                        noValidate
                    >
                        <div className="support-create-field">
                            <label htmlFor="support-order">
                                Order number{' '}
                                <span className="support-required">
                                    (required)
                                </span>
                            </label>
                            <ChoiceDropdown
                                id="support-order"
                                label="Order number (required)"
                                options={options}
                                className="support-order-choice"
                                popupClassName="support-order-menu"
                                placeholder="Choose an order"
                                value={form.data.order_number}
                                onChange={(order) =>
                                    change('order_number', order)
                                }
                                triggerValue={
                                    selected && (
                                        <span className="support-order-option">
                                            <bdi>{selected.value}</bdi>
                                            <span>{selected.detail}</span>
                                        </span>
                                    )
                                }
                                renderItem={(option) => (
                                    <span className="support-order-option">
                                        <bdi>{option.value}</bdi>
                                        <span>
                                            {
                                                ordersByNumber.get(option.value)
                                                    ?.detail
                                            }
                                        </span>
                                    </span>
                                )}
                                aria-invalid={Boolean(form.errors.order_number)}
                                aria-describedby={
                                    form.errors.order_number
                                        ? 'support-order-error'
                                        : undefined
                                }
                                disabled={form.processing}
                            />
                            {form.errors.order_number && (
                                <p
                                    id="support-order-error"
                                    className="support-error"
                                    role="alert"
                                >
                                    {form.errors.order_number}
                                </p>
                            )}
                        </div>
                        <div className="support-create-field">
                            <label htmlFor="support-subject">Subject</label>
                            <Input
                                id="support-subject"
                                name="subject"
                                maxLength={120}
                                value={form.data.subject}
                                onValueChange={(subject) =>
                                    change('subject', subject)
                                }
                                onBlur={(event) =>
                                    validateField(
                                        'subject',
                                        event.relatedTarget,
                                    )
                                }
                                disabled={form.processing}
                                required
                                autoComplete="off"
                                aria-invalid={Boolean(form.errors.subject)}
                                aria-describedby={
                                    form.errors.subject
                                        ? 'support-subject-error'
                                        : undefined
                                }
                            />
                            {form.errors.subject && (
                                <p
                                    id="support-subject-error"
                                    className="support-error"
                                    role="alert"
                                >
                                    {form.errors.subject}
                                </p>
                            )}
                        </div>
                        <div className="support-create-field">
                            <label htmlFor="support-message">
                                What can we help with?
                            </label>
                            <Textarea
                                id="support-message"
                                name="message"
                                value={form.data.message}
                                onValueChange={(message) =>
                                    change('message', message)
                                }
                                onBlur={(event) =>
                                    validateField(
                                        'message',
                                        event.relatedTarget,
                                    )
                                }
                                rows={6}
                                maxLength={3000}
                                disabled={form.processing}
                                required
                                aria-invalid={Boolean(form.errors.message)}
                                aria-describedby={
                                    form.errors.message
                                        ? 'support-message-error'
                                        : undefined
                                }
                            />
                            {form.errors.message && (
                                <p
                                    id="support-message-error"
                                    className="support-error"
                                    role="alert"
                                >
                                    {form.errors.message}
                                </p>
                            )}
                        </div>
                        {submissionError && (
                            <p role="alert" className="support-error">
                                {submissionError}
                            </p>
                        )}
                        <Button
                            type="submit"
                            className="support-primary"
                            disabled={form.processing}
                        >
                            {form.processing ? 'Submitting…' : 'Submit ticket'}
                        </Button>
                    </form>
                ) : (
                    <div className="support-create-form">
                        <p className="support-required">
                            A support ticket needs an order from your account.
                        </p>
                        <Link className="support-secondary" href="/my-orders">
                            View my orders
                        </Link>
                    </div>
                )}
            </div>
        </CustomerAccountPage>
    );
}
