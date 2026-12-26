import { useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import {
    Field,
    FieldDescription,
    FieldError,
    FieldLabel,
} from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Textarea } from '@ui-sdk/react/textarea';
import { useRef, type FormEvent } from 'react';
import { toast } from 'sonner';
import {
    OrderReturnDetails,
    type OrderReturn,
} from '@/components/order-return-details';
import { formatMoney } from '@/lib/money';

const control =
    'admin-glass-input min-h-11 w-full rounded-xl px-3 py-2 text-sm';
const action =
    'min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60';
const primary = `admin-btn-primary ${action}`;
const secondary = `admin-glass-pill text-admin-ink ${action}`;
const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

export function AdminOrderReturns({
    order,
    returns,
    currency,
    limit,
}: {
    order: number;
    returns: OrderReturn[];
    currency: string;
    limit: string;
}) {
    if (!returns.length) return null;

    return (
        <section className="admin-modal-section space-y-3 p-4">
            <h3 className="text-sm font-semibold">Returns</h3>
            <ul className="divide-y divide-admin-line">
                {returns.map((item) => (
                    <li
                        className="space-y-3 py-3 first:pt-0 last:pb-0"
                        key={item.id}
                    >
                        <OrderReturnDetails
                            item={item}
                            currency={currency}
                            date={date.format(new Date(item.createdAt))}
                        />
                        {(item.status === 'requested' ||
                            item.status === 'approved' ||
                            item.refund?.pending) && (
                            <ReturnForm
                                key={item.status}
                                order={order}
                                item={item}
                                currency={currency}
                                limit={limit}
                            />
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}

type Action = 'approve' | 'decline' | 'complete' | 'record-refund';

const messages: Record<Action, string> = {
    approve: 'Return approved.',
    decline: 'Return declined.',
    complete: 'Return completed.',
    'record-refund': 'Refund recorded.',
};

function ReturnForm({
    order,
    item,
    currency,
    limit,
}: {
    order: number;
    item: OrderReturn;
    currency: string;
    limit: string;
}) {
    const form = useForm({
        action: '',
        customer_message: '',
        refund_amount: Number(limit) === 0 ? '0' : '',
        refund_reference: '',
    });
    const fieldRef = useRef<HTMLTextAreaElement>(null);
    const amountRef = useRef<HTMLInputElement>(null);
    const refundRef = useRef<HTMLInputElement>(null);
    const reviewing = item.status === 'requested';
    const approved = item.status === 'approved';

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const button = (event.nativeEvent as SubmitEvent)
            .submitter as HTMLButtonElement | null;
        const action = button?.value as Action | undefined;
        if (!action) return;
        form.transform((data) => ({ ...data, action }));
        form.put(`/admin/orders/${order}/returns/${item.id}`, {
            preserveScroll: true,
            onSuccess: () => toast.success(messages[action]),
            onError: (errors) => {
                if (errors.refund_amount) amountRef.current?.focus();
                else if (errors.refund_reference) refundRef.current?.focus();
                else fieldRef.current?.focus();
            },
        });
    }

    return (
        <form
            className="grid gap-3"
            aria-label={`Manage return ${item.id}`}
            onSubmit={submit}
        >
            {approved && (
                <>
                    <p className="text-sm text-admin-muted">
                        Review the returned items or supporting evidence before
                        completing the return.
                    </p>
                    <Field
                        name="refund_amount"
                        invalid={Boolean(form.errors.refund_amount)}
                    >
                        <FieldLabel className="mb-1 block text-sm font-medium">
                            Refund amount ({currency})
                        </FieldLabel>
                        <Input
                            className={control}
                            ref={amountRef}
                            inputMode="decimal"
                            autoComplete="off"
                            required
                            value={form.data.refund_amount}
                            onValueChange={(value) =>
                                form.setData('refund_amount', value)
                            }
                        />
                        {form.errors.refund_amount ? (
                            <FieldError
                                match
                                className="mt-1 block text-xs text-admin-danger"
                            >
                                {form.errors.refund_amount}
                            </FieldError>
                        ) : (
                            <FieldDescription className="mt-1 block text-xs text-admin-muted">
                                Up to {formatMoney(limit, 3, currency)} remains
                                refundable. Delivery fees are excluded. Enter 0
                                if no refund is due.
                            </FieldDescription>
                        )}
                    </Field>
                </>
            )}
            {(reviewing || approved) && (
                <Field
                    name="customer_message"
                    invalid={Boolean(form.errors.customer_message)}
                >
                    <FieldLabel className="mb-1 block text-sm font-medium">
                        {reviewing
                            ? 'Message to customer'
                            : 'Completion note for customer (optional)'}
                    </FieldLabel>
                    <Textarea
                        ref={fieldRef}
                        className={control}
                        rows={2}
                        maxLength={500}
                        required={reviewing}
                        value={form.data.customer_message}
                        onValueChange={(value) =>
                            form.setData('customer_message', value)
                        }
                    />
                    {form.errors.customer_message && (
                        <FieldError
                            match
                            className="mt-1 block text-xs text-admin-danger"
                        >
                            {form.errors.customer_message}
                        </FieldError>
                    )}
                </Field>
            )}
            {item.refund?.pending && (
                <Field
                    name="refund_reference"
                    invalid={Boolean(form.errors.refund_reference)}
                >
                    <p className="mb-2 text-sm text-admin-muted">
                        Confirm that the refund has been paid, then enter its
                        reference.
                    </p>
                    <FieldLabel className="mb-1 block text-sm font-medium">
                        Refund reference
                    </FieldLabel>
                    <Input
                        ref={refundRef}
                        className={control}
                        maxLength={120}
                        autoComplete="off"
                        spellCheck={false}
                        required
                        value={form.data.refund_reference}
                        onValueChange={(value) =>
                            form.setData('refund_reference', value)
                        }
                    />
                    {form.errors.refund_reference && (
                        <FieldError
                            match
                            className="mt-1 block text-xs text-admin-danger"
                        >
                            {form.errors.refund_reference}
                        </FieldError>
                    )}
                </Field>
            )}
            {form.errors.action && (
                <p role="alert" className="text-xs text-admin-danger">
                    {form.errors.action}
                </p>
            )}
            <div className="flex flex-wrap gap-2" aria-busy={form.processing}>
                {reviewing && (
                    <>
                        <Button
                            type="submit"
                            name="action"
                            value="approve"
                            className={primary}
                            disabled={form.processing}
                            data-agent-confirm="Approves the return and sends instructions to the customer"
                        >
                            Approve return
                        </Button>
                        <Button
                            type="submit"
                            name="action"
                            value="decline"
                            className={secondary}
                            disabled={form.processing}
                            data-agent-confirm="Declines the return and sends the reason to the customer"
                        >
                            Decline return
                        </Button>
                    </>
                )}
                {approved && (
                    <Button
                        type="submit"
                        name="action"
                        value="complete"
                        className={primary}
                        disabled={form.processing}
                        data-agent-confirm="Completes the return and records the refund amount"
                    >
                        Complete return
                    </Button>
                )}
                {item.refund?.pending && (
                    <Button
                        type="submit"
                        name="action"
                        value="record-refund"
                        className={primary}
                        disabled={form.processing}
                        data-agent-confirm="Records a refund that has already been paid"
                    >
                        Record completed refund
                    </Button>
                )}
                {form.processing && (
                    <span role="status" className="self-center text-sm">
                        Saving…
                    </span>
                )}
            </div>
        </form>
    );
}
