import { useForm, usePage } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@ui-sdk/react/dialog';
import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Textarea } from '@ui-sdk/react/textarea';
import { useId, useRef, useState, type FormEvent } from 'react';
import {
    OrderReturnDetails,
    type OrderReturn,
} from '@/components/order-return-details';
import { orderDate } from './index';

type ReturnItem = { id: number; product_name: string; variant_name: string };

const focus =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nm-berry';
const control = `w-full rounded-lg border border-nm-rose bg-nm-paper px-3 py-2 text-base ${focus}`;
const action = `inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-60 ${focus}`;
const primary = `${action} bg-nm-berry text-nm-paper enabled:hover:brightness-110 motion-reduce:transition-none`;
const secondary = `${action} border border-nm-rose text-nm-berry hover:bg-nm-blush`;

export function OrderActions({
    number,
    currency,
    canCancel,
    returns,
    returnQuantities,
    returnRequestKey,
    items,
}: {
    number: string;
    currency: string;
    canCancel: boolean;
    returns: OrderReturn[];
    returnQuantities: Record<number, number>;
    returnRequestKey: string | null;
    items: ReturnItem[];
}) {
    const { flash } = usePage();
    const [confirmation, setConfirmation] = useState('');
    const success = typeof flash?.success === 'string' ? flash.success : confirmation;
    const status = useRef<HTMLParagraphElement>(null);
    const cancellationCutoff = useId();
    const returnItems = items.filter((item) => returnQuantities[item.id] > 0);
    if (!canCancel && !returnItems.length && !returns.length && !success)
        return null;

    const focusStatus = (message: string) => {
        setConfirmation(message);
        requestAnimationFrame(() => status.current?.focus());
    };
    const path = `/my-orders/${encodeURIComponent(number)}`;

    return (
        <section
            className="order-side-section"
            aria-labelledby="order-actions"
        >
            <h2 className="sr-only" id="order-actions">
                Cancellations and returns
            </h2>
            <p
                role="status"
                aria-live="polite"
                tabIndex={-1}
                ref={status}
                className="empty:hidden mt-2 text-sm font-semibold text-nm-berry"
            >
                {success}
            </p>
            {(canCancel || returnItems.length > 0) && (
                <div className="grid justify-items-start">
                    {canCancel && (
                        <div>
                            <RequestDialog
                                path={`${path}/cancel`}
                                onSuccess={focusStatus}
                                describedBy={cancellationCutoff}
                            />
                            <p id={cancellationCutoff} className="mt-2 text-sm text-nm-muted">
                                You can cancel until your order ships.
                            </p>
                        </div>
                    )}
                    {returnItems.length > 0 && returnRequestKey && (
                        <RequestDialog
                            path={`${path}/returns`}
                            onSuccess={focusStatus}
                            returnItems={returnItems}
                            quantities={returnQuantities}
                            requestKey={returnRequestKey}
                        />
                    )}
                </div>
            )}
            {returns.length > 0 && (
                <ul className="mt-3 divide-y divide-nm-line">
                    {returns.map((item) => (
                        <li key={item.id} className="py-3 last:pb-0">
                            <OrderReturnDetails
                                item={item}
                                currency={currency}
                                date={orderDate(item.createdAt)}
                            />
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

function RequestDialog({
    path,
    onSuccess,
    returnItems,
    quantities,
    requestKey,
    describedBy,
}: {
    path: string;
    onSuccess: (message: string) => void;
    returnItems?: ReturnItem[];
    quantities?: Record<number, number>;
    requestKey?: string;
    describedBy?: string;
}) {
    const [open, setOpen] = useState(false);
    const firstField = useRef<HTMLInputElement>(null);
    const reasonField = useRef<HTMLTextAreaElement>(null);
    const activeRequestKey = useRef<string | undefined>(undefined);
    const form = useForm({ reason: '', items: {} as Record<number, number> });
    const isReturn = Boolean(returnItems);
    const title = isReturn ? 'Request a return' : 'Cancel order';
    const itemError = Object.entries(form.errors).find(
        ([field]) => field === 'items' || field.startsWith('items.'),
    )?.[1];
    const formError = itemError || usePage().props.errors.action;

    function submit(event: FormEvent) {
        event.preventDefault();
        if (isReturn) activeRequestKey.current ??= requestKey;
        form.transform((data) =>
            isReturn
                ? { ...data, request_key: activeRequestKey.current }
                : { reason: data.reason },
        );
        form.post(path, {
            preserveScroll: true,
            onSuccess: ({ flash }) => {
                activeRequestKey.current = undefined;
                setOpen(false);
                form.reset();
                onSuccess(typeof flash.success === 'string' ? flash.success : '');
            },
            onError: (errors) => {
                if (errors.reason) reasonField.current?.focus();
                else firstField.current?.focus();
            },
        });
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!form.processing) setOpen(next);
            }}
        >
            <DialogTrigger
                className={isReturn ? secondary : 'order-action-button'}
                aria-describedby={describedBy}
            >
                {title}
            </DialogTrigger>
            <DialogBackdrop className="fixed inset-0 z-[120] bg-black/60" />
            <DialogContent
                initialFocus={isReturn ? undefined : 'content'}
                className="fixed inset-x-0 top-1/2 z-[121] mx-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-y-1/2 overflow-auto overscroll-contain rounded-xl bg-nm-paper p-5 text-nm-ink shadow-xl sm:p-6"
            >
                <DialogTitle className="text-2xl font-semibold">{title}</DialogTitle>
                <DialogDescription className="mt-2 text-sm">
                    {isReturn
                        ? 'Choose the items and quantities. We’ll review your request and share the next steps here.'
                        : 'We’ll stop preparing your order. If you paid already, you can follow the refund here.'}
                </DialogDescription>
                <form className="mt-4 grid gap-4" onSubmit={submit}>
                    {returnItems && (
                        <fieldset className="grid gap-2">
                            <legend className="mb-1 text-sm font-semibold">
                                Items to return
                            </legend>
                            {returnItems.map((item, index) => (
                                <Field
                                    key={item.id}
                                    name={`items[${item.id}]`}
                                    className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-2 border-b border-nm-line pb-2"
                                >
                                    <FieldLabel className="text-sm wrap-anywhere">
                                        <span className="block font-medium">
                                            {item.product_name}
                                        </span>
                                        {item.variant_name && (
                                            <span className="block">
                                                {item.variant_name}
                                            </span>
                                        )}
                                        <span className="block text-xs">
                                            Up to {quantities?.[item.id]}
                                        </span>
                                        <span className="sr-only">
                                            Quantity to return
                                        </span>
                                    </FieldLabel>
                                    <Input
                                        ref={
                                            index === 0 ? firstField : undefined
                                        }
                                        type="number"
                                        min={0}
                                        max={quantities?.[item.id]}
                                        step={1}
                                        inputMode="numeric"
                                        className={control}
                                        autoComplete="off"
                                        value={String(
                                            form.data.items[item.id] ?? 0,
                                        )}
                                        onValueChange={(value) =>
                                            form.setData('items', {
                                                ...form.data.items,
                                                [item.id]: Number(value),
                                            })
                                        }
                                    />
                                </Field>
                            ))}
                        </fieldset>
                    )}
                    <Field name="reason" invalid={Boolean(form.errors.reason)}>
                        <FieldLabel className="mb-1 block text-sm font-medium">
                            {isReturn
                                ? 'Reason for the return'
                                : 'Reason for cancellation'}
                        </FieldLabel>
                        <Textarea
                            ref={reasonField}
                            required
                            maxLength={500}
                            rows={3}
                            autoComplete="off"
                            className={control}
                            value={form.data.reason}
                            onValueChange={(value) =>
                                form.setData('reason', value)
                            }
                        />
                        {form.errors.reason && (
                            <FieldError match className="text-sm text-nm-berry">
                                {form.errors.reason}
                            </FieldError>
                        )}
                    </Field>
                    {formError && (
                        <p role="alert" className="text-sm text-nm-berry">
                            {formError}
                        </p>
                    )}
                    <div className="flex flex-wrap justify-end gap-2">
                        <DialogClose
                            className={secondary}
                            disabled={form.processing}
                        >
                            {isReturn ? 'Back' : 'Keep order'}
                        </DialogClose>
                        <Button
                            type="submit"
                            disabled={form.processing}
                            className={primary}
                            data-agent-confirm={
                                isReturn
                                    ? 'Submits a return request for the selected items'
                                    : 'Cancels the order before dispatch'
                            }
                        >
                            {form.processing
                                ? 'Sending…'
                                : isReturn
                                  ? 'Submit return request'
                                  : 'Confirm cancellation'}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
