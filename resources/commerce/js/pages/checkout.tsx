import '../../css/checkout.css';

import { Form, Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { Radio, RadioGroup, RadioIndicator } from '@ui-sdk/react/radio';
import {
    Banknote,
    Check,
    ChevronDown,
    Clock,
    CreditCard,
    LoaderCircle,
    MapPin,
    Package,
    Tag,
    Truck,
} from 'lucide-react';
import {
    useEffect,
    useRef,
    useState,
    type FormEvent,
    type ReactNode,
} from 'react';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { OrderAddress } from '@/components/order-address';
import { OrderTotals, type OrderTax } from '@/components/order-totals';
import {
    CheckoutAddressForm,
    type CheckoutAddress,
} from '@/components/storefront/checkout-address';
import { useStorefront } from '@/hooks/use-storefront';
import { formatMoney } from '@/lib/money';
import { deliveryEstimateLabel, type DeliveryEstimate } from '@/lib/delivery';

type CheckoutItem = {
    variantId: number;
    productName: string;
    variantName: string;
    brand: string;
    image: string;
    quantity: number;
    unitAmount: number;
    href: string;
};

type CheckoutStage =
    | 'delivery'
    | 'card'
    | 'otp'
    | 'processing'
    | 'online'
    | 'expired'
    | 'unavailable'
    | 'failed';

type CheckoutProps = {
    items: CheckoutItem[];
    unavailableCount: number;
    orderNumber: string;
    subtotal: number;
    discountAmount: number;
    discountCode: string | null;
    paymentOptions: { value: string; label: string }[];
    onlinePaymentUrl: string | null;
    onlineStatusUrl: string | null;
    deliveryAmount: number | null;
    deliveryArea: string | null;
    currency: string;
    tax: (OrderTax & { amount: number }) | null;
    deliveryEstimate: DeliveryEstimate;
    deliveryCountries: { value: string; label: string }[];
    deliveryAreas: { value: string; label: string }[];
    total: number | null;
    freeDeliveryThreshold: string | null;
    customer: { name: string; phone: string | null };
    addresses: CheckoutAddress[];
    selectedAddress: CheckoutAddress | null;
    addressTypes: string[];
    stage: CheckoutStage;
    processingDelay: number | null;
    reservationExpiresAt: number | null;
    serverTime: number;
    orderUrl: string | null;
    demoCode: string | null;
};

const testCard = [
    {
        id: 'demo-number',
        label: 'Test card number',
        value: '4242 4242 4242 4242',
        wide: true,
    },
    { id: 'demo-expiry', label: 'Expiry date', value: '12/30' },
    { id: 'demo-cvc', label: 'Security code', value: '123' },
] as const;

function Progress({ stage }: { stage: CheckoutStage }) {
    const active = stage === 'delivery' ? 1 : 2;
    const stopped =
        stage === 'expired' || stage === 'failed' || stage === 'unavailable';
    return (
        <ol className="checkout-progress" aria-label="Checkout progress">
            {['Sign in', 'Delivery', 'Payment'].map((label, index) => {
                const done = index === 0 || (!stopped && index < active);
                const step = (
                    <>
                        <span
                            className="checkout-progress-mark"
                            aria-hidden="true"
                        >
                            {done ? <Check /> : index + 1}
                        </span>
                        <span>
                            {label}
                            {done && (
                                <span className="sr-only"> completed</span>
                            )}
                        </span>
                    </>
                );
                return (
                    <li
                        key={label}
                        data-done={done}
                        aria-current={
                            index === active && !stopped ? 'step' : undefined
                        }
                    >
                        {index === 1 && stage === 'card' ? (
                            <Link
                                href="/checkout?step=delivery"
                                className="checkout-progress-step"
                            >
                                {step}
                            </Link>
                        ) : (
                            <span className="checkout-progress-step">
                                {step}
                            </span>
                        )}
                    </li>
                );
            })}
        </ol>
    );
}

type CheckoutAction = {
    form: string;
    label: string;
    disabled: boolean;
    pending: boolean;
};

function CheckoutSummary({
    items,
    subtotal,
    discountAmount,
    discountCode,
    deliveryAmount,
    deliveryArea,
    currency,
    tax,
    deliveryEstimate,
    total,
    freeDeliveryThreshold,
    orderNumber,
    stage,
    action,
}: Pick<
    CheckoutProps,
    | 'items'
    | 'subtotal'
    | 'discountAmount'
    | 'discountCode'
    | 'deliveryAmount'
    | 'deliveryArea'
    | 'currency'
    | 'tax'
    | 'deliveryEstimate'
    | 'total'
    | 'freeDeliveryThreshold'
    | 'orderNumber'
    | 'stage'
> & { action?: CheckoutAction }) {
    const estimate = deliveryEstimateLabel(deliveryEstimate);
    const count = items.reduce((quantity, item) => quantity + item.quantity, 0);
    const remaining =
        Math.round(Number(freeDeliveryThreshold) * 1000) -
        subtotal +
        discountAmount;
    const totalLabel =
        total === null ? null : formatMoney(total / 1000, 3, currency);
    return (
        <section
            className="checkout-panel checkout-summary"
            aria-labelledby="checkout-items"
        >
            <div className="checkout-section-heading">
                <h2 id="checkout-items" data-storefront-translate="">
                    Order summary
                </h2>
                <span>
                    {count} {count === 1 ? 'item' : 'items'}
                </span>
            </div>
            <ul className="checkout-items">
                {items.map((item) => (
                    <li key={item.variantId}>
                        <Link href={item.href} className="checkout-item-link">
                            {item.image ? (
                                <img
                                    src={item.image}
                                    alt=""
                                    width={52}
                                    height={52}
                                    loading="lazy"
                                />
                            ) : (
                                <span className="checkout-item-placeholder">
                                    <Package aria-hidden="true" />
                                </span>
                            )}
                            <div>
                                <strong>{item.productName}</strong>
                                <span>
                                    {item.variantName} · Qty {item.quantity}
                                </span>
                            </div>
                        </Link>
                        <span>
                            {formatMoney(
                                (item.unitAmount * item.quantity) / 1000,
                                3,
                                currency,
                            )}
                        </span>
                    </li>
                ))}
            </ul>
            {stage === 'card' && (
                <DiscountForm
                    key={orderNumber}
                    orderNumber={orderNumber}
                    discountCode={discountCode}
                />
            )}
            <div role="status" aria-atomic="true">
                <OrderTotals
                    subtotal={subtotal / 1000}
                    discountAmount={discountAmount / 1000}
                    discountCode={discountCode}
                    delivery={
                        deliveryAmount === null ? null : deliveryAmount / 1000
                    }
                    deliveryArea={deliveryArea}
                    currency={currency}
                    tax={tax ? { ...tax, amount: tax.amount / 1000 } : null}
                    total={total === null ? null : total / 1000}
                    precision={3}
                    className="checkout-totals"
                    hideTotal={Boolean(action && totalLabel)}
                    checkout
                />
            </div>
            {remaining > 0 && deliveryAmount !== 0 && (
                <p className="checkout-muted checkout-delivery-estimate">
                    {`Add ${formatMoney(remaining / 1000, 3, currency)} more for free delivery`}
                </p>
            )}
            {estimate && (
                <p className="checkout-delivery-estimate">
                    <Truck aria-hidden="true" />{' '}
                    {deliveryEstimate.max === 0
                        ? 'Arrives today'
                        : `Arrives in ${estimate}`}
                </p>
            )}
            {action && (
                <div className="checkout-submit-bar">
                    {totalLabel && (
                        <div className="checkout-payment-total">
                            <span>Order total</span>
                            <strong>{totalLabel}</strong>
                        </div>
                    )}
                    <button
                        className="checkout-primary"
                        type="submit"
                        form={action.form}
                        disabled={action.disabled}
                    >
                        {action.label}
                        {totalLabel && !action.pending && (
                            <span className="checkout-submit-amount">
                                {' '}
                                · {totalLabel}
                            </span>
                        )}
                    </button>
                </div>
            )}
        </section>
    );
}

function Delivery(props: CheckoutProps) {
    const { addresses, selectedAddress, customer, orderNumber, addressTypes } =
        props;
    const [editId, setEditId] = useState<number | null | undefined>(
        selectedAddress ? undefined : null,
    );
    const [choosing, setChoosing] = useState(false);
    const [addressId, setAddressId] = useState(selectedAddress?.id ?? 0);
    const deliveryPanel = useRef<HTMLElement>(null);
    const action = useForm({
        order_number: orderNumber,
        address_id: selectedAddress?.id ?? 0,
        confirm: false,
    });
    const errors: Record<string, string | undefined> = action.errors;

    useEffect(() => {
        if (editId === undefined) {
            deliveryPanel.current
                ?.querySelector<HTMLElement>('h2')
                ?.focus({ preventScroll: true });
        }
    }, [editId]);

    function choose(id: number, confirm: boolean) {
        if (!id || action.processing) return;
        action.transform((data) => ({ ...data, address_id: id, confirm }));
        action.post('/checkout/delivery', {
            preserveScroll: !confirm,
            onSuccess: () => setChoosing(false),
        });
    }

    if (editId !== undefined) {
        return (
            <CheckoutAddressForm
                key={editId ?? 'new'}
                address={addresses.find((address) => address.id === editId)}
                customer={customer}
                addressTypes={addressTypes}
                orderNumber={orderNumber}
                countries={props.deliveryCountries}
                deliveryAreas={props.deliveryAreas}
                onBack={
                    selectedAddress ? () => setEditId(undefined) : undefined
                }
                onSave={() => {
                    setEditId(undefined);
                    setChoosing(false);
                }}
            />
        );
    }

    if (!selectedAddress) return null;

    const availableAddresses = addresses.filter(
        (address) => !address.deliveryIssue,
    );
    const canChangeAddress =
        availableAddresses.length > 1 ||
        (availableAddresses.length === 1 && !!selectedAddress.deliveryIssue);

    return (
        <>
            <section
                ref={deliveryPanel}
                className="checkout-panel"
                aria-labelledby="checkout-stage-title"
            >
                <div className="checkout-section-heading">
                    <h2 id="checkout-stage-title" tabIndex={-1}>
                        Delivery address
                    </h2>
                    <button
                        type="button"
                        className="checkout-text-action"
                        onClick={() => setEditId(null)}
                    >
                        Add new address
                    </button>
                </div>
                <div className="checkout-saved-address">
                    <MapPin aria-hidden="true" />
                    <OrderAddress address={selectedAddress} />
                </div>
                {selectedAddress.deliveryIssue ? (
                    <p className="checkout-error" role="status">
                        {selectedAddress.deliveryIssue}
                    </p>
                ) : (
                    !selectedAddress.complete && (
                        <p className="checkout-error" role="status">
                            {selectedAddress.phoneError ??
                                'Complete this address before shipping.'}
                        </p>
                    )
                )}
                <div className="checkout-address-actions">
                    {selectedAddress.country_code ===
                        props.deliveryCountries[0]?.value && (
                        <button
                            type="button"
                            className="checkout-text-action"
                            onClick={() => setEditId(selectedAddress.id)}
                        >
                            Edit address
                        </button>
                    )}
                    {canChangeAddress && (
                        <button
                            type="button"
                            className="checkout-text-action"
                            aria-expanded={choosing}
                            aria-controls="checkout-address-picker"
                            onClick={() => {
                                setAddressId(
                                    selectedAddress.deliveryIssue
                                        ? availableAddresses[0].id
                                        : selectedAddress.id,
                                );
                                setChoosing((current) => !current);
                            }}
                        >
                            Change address ({availableAddresses.length})
                        </button>
                    )}
                </div>
                {choosing && (
                    <div
                        id="checkout-address-picker"
                        className="checkout-address-picker"
                    >
                        <ChoiceDropdown
                            className="checkout-choice"
                            popupClassName="checkout-choice-popup"
                            label="Saved addresses"
                            value={addressId}
                            options={availableAddresses.map((address) => ({
                                value: String(address.id),
                                label: [
                                    address.address_type,
                                    address.recipient_name,
                                    address.delivery_area,
                                    address.city,
                                    address.country_name,
                                    address.pincode,
                                    address.zone_number &&
                                        `Zone ${address.zone_number}`,
                                    address.street_number &&
                                        `Street ${address.street_number}`,
                                    address.building_number &&
                                        `Building ${address.building_number}`,
                                    address.unit && `Unit ${address.unit}`,
                                ]
                                    .filter(Boolean)
                                    .join(' · '),
                            }))}
                            onChange={(value) => setAddressId(Number(value))}
                            searchable={availableAddresses.length > 6}
                        />
                        <button
                            className="checkout-secondary"
                            type="button"
                            disabled={action.processing}
                            onClick={() => choose(addressId, false)}
                        >
                            Use this address
                        </button>
                    </div>
                )}
                {(errors.address_id || errors.checkout) && (
                    <p className="checkout-error" role="alert">
                        {errors.address_id ?? errors.checkout}
                    </p>
                )}
                <div className="checkout-actions">
                    <button
                        type="button"
                        className="checkout-primary"
                        disabled={
                            !selectedAddress.complete ||
                            !!selectedAddress.deliveryIssue ||
                            action.processing ||
                            choosing
                        }
                        onClick={() => choose(selectedAddress.id, true)}
                    >
                        {action.processing
                            ? 'Confirming address…'
                            : 'Continue to payment'}
                    </button>
                </div>
            </section>
        </>
    );
}

function DiscountForm({
    orderNumber,
    discountCode,
}: Pick<CheckoutProps, 'orderNumber' | 'discountCode'>) {
    const disclosure = useRef<HTMLDetailsElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const form = useForm({
        order_number: orderNumber,
        code: discountCode ?? '',
    });

    function apply(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.transform((data) => ({ ...data, code: data.code.trim() }));
        form.post('/checkout/discount', {
            preserveScroll: true,
            onError: () => requestAnimationFrame(() => input.current?.focus()),
        });
    }

    function remove() {
        form.transform((data) => ({ ...data, code: '' }));
        form.post('/checkout/discount', {
            preserveScroll: true,
            onSuccess: () => {
                form.setData('code', '');
                requestAnimationFrame(() =>
                    disclosure.current?.querySelector('summary')?.focus(),
                );
            },
        });
    }

    return (
        <details
            ref={disclosure}
            className="checkout-discount"
            open={discountCode ? true : undefined}
        >
            <summary>
                <Tag aria-hidden="true" />
                <span>
                    {discountCode
                        ? 'Discount code applied'
                        : 'Have a discount code?'}
                </span>
                <ChevronDown aria-hidden="true" />
            </summary>
            <form onSubmit={apply}>
                <div className="checkout-field">
                    <label htmlFor="checkout-discount">Discount code</label>
                    <div className="checkout-discount-controls">
                        <input
                            ref={input}
                            id="checkout-discount"
                            name="code"
                            autoComplete="off"
                            autoCapitalize="characters"
                            spellCheck={false}
                            maxLength={32}
                            disabled={form.processing}
                            value={form.data.code}
                            onChange={(event) =>
                                form.setData('code', event.target.value)
                            }
                            aria-invalid={Boolean(form.errors.code)}
                            aria-describedby={
                                form.errors.code
                                    ? 'checkout-discount-error'
                                    : undefined
                            }
                        />
                        <button
                            type="submit"
                            className="checkout-secondary"
                            disabled={form.processing || !form.data.code.trim()}
                        >
                            {form.processing ? 'Updating…' : 'Apply'}
                        </button>
                    </div>
                    {form.errors.code && (
                        <p
                            id="checkout-discount-error"
                            className="checkout-error"
                            role="alert"
                        >
                            {form.errors.code}
                        </p>
                    )}
                </div>
                {discountCode && (
                    <div className="checkout-discount-controls">
                        <p className="checkout-muted" role="status">
                            {discountCode} applied
                        </p>
                        <button
                            type="button"
                            className="checkout-text-action"
                            disabled={form.processing}
                            onClick={remove}
                        >
                            Remove code
                        </button>
                    </div>
                )}
            </form>
        </details>
    );
}

function OnlinePending({ props }: { props: CheckoutProps }) {
    const { errors } = usePage().props;
    return (
        <section className="checkout-panel">
            <h2 id="checkout-stage-title" tabIndex={-1}>
                Online payment pending
            </h2>
            <p className="checkout-muted">
                Your order will be confirmed as soon as the payment is verified.
            </p>
            {errors.payment && (
                <p className="checkout-error" role="alert">
                    {errors.payment}
                </p>
            )}
            {props.onlinePaymentUrl && (
                <a className="checkout-secondary" href={props.onlinePaymentUrl}>
                    Return to payment
                </a>
            )}
            {props.onlineStatusUrl && (
                <Link
                    className="checkout-text-action"
                    href={props.onlineStatusUrl}
                >
                    Check payment status
                </Link>
            )}
        </section>
    );
}

const paymentDetails: Record<
    string,
    { icon: typeof Banknote; description: string }
> = {
    cod: {
        icon: Banknote,
        description: 'Pay in cash when your order arrives.',
    },
    demo: { icon: CreditCard, description: 'Simulate a card payment.' },
    online: {
        icon: CreditCard,
        description: 'Pay securely through MyFatoorah.',
    },
    free: { icon: Check, description: 'No payment is due for this order.' },
};

function ConfirmedAddress({
    address,
    editable,
}: {
    address: CheckoutAddress;
    editable: boolean;
}) {
    return (
        <section
            className="checkout-panel checkout-confirmed-address"
            aria-labelledby="checkout-confirmed-address"
        >
            <div className="checkout-section-heading">
                <h2 id="checkout-confirmed-address">Deliver to</h2>
                {editable && (
                    <Link
                        href="/checkout?step=delivery"
                        className="checkout-text-action checkout-change-address"
                    >
                        Change address
                    </Link>
                )}
            </div>
            <div className="checkout-saved-address">
                <MapPin aria-hidden="true" />
                <OrderAddress address={address} compact />
            </div>
        </section>
    );
}

function PaymentForm({ props }: { props: CheckoutProps }) {
    const {
        orderNumber,
        subtotal,
        deliveryAmount,
        tax,
        stage,
        demoCode,
        selectedAddress,
    } = props;
    const [cardFilled, setCardFilled] = useState(false);
    const [preferred, setPreferred] = useState(
        props.paymentOptions[0]?.value ?? '',
    );
    const method = props.paymentOptions.some(
        (option) => option.value === preferred,
    )
        ? preferred
        : props.paymentOptions[0]?.value;
    const demo = method === 'demo';
    const form = useForm({ code: '' });
    const errors: Record<string, string | undefined> = form.errors;

    const submitting = useRef(false);
    const formId = 'checkout-payment-form';
    const canSubmit =
        stage === 'card'
            ? Boolean(method) &&
              deliveryAmount !== null &&
              (!demo || cardFilled)
            : form.data.code.length === 6;
    const action: CheckoutAction = {
        form: formId,
        label: form.processing
            ? 'Placing order…'
            : stage === 'card' && demo
              ? 'Continue to verification'
              : stage === 'card' && method === 'online'
                ? 'Continue to online payment'
                : 'Place order',
        disabled: form.processing || !canSubmit,
        pending: form.processing,
    };

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (submitting.current || action.disabled) return;

        submitting.current = true;
        const options = {
            onFinish: () => {
                submitting.current = false;
            },
        };
        if (stage === 'card') {
            form.transform(() => ({
                order_number: orderNumber,
                subtotal,
                delivery_amount: deliveryAmount,
                currency: props.currency,
                method,
                discount_amount: props.discountAmount,
                discount_code: props.discountCode,
                tax_amount: tax?.amount ?? 0,
            }));
            form.post(
                demo ? '/checkout/demo/start' : '/checkout/place',
                options,
            );
        } else {
            form.transform(({ code }) => ({ order_number: orderNumber, code }));
            form.post('/checkout/demo/verify', options);
        }
    }

    return (
        <div className="meridian-checkout-grid">
            <form
                id={formId}
                onSubmit={submit}
                className="checkout-panel checkout-payment"
                aria-labelledby="checkout-stage-title"
                aria-busy={form.processing}
            >
                <div className="checkout-section-heading">
                    <h2 id="checkout-stage-title" tabIndex={-1}>
                        {stage === 'card'
                            ? 'Payment method'
                            : 'Enter the demo code'}
                    </h2>
                </div>
                {stage === 'card' && props.paymentOptions.length > 0 && (
                    <RadioGroup
                        aria-labelledby="checkout-stage-title"
                        className="checkout-payment-methods"
                        name="payment-method"
                        value={method}
                        disabled={form.processing}
                        onValueChange={(value) => setPreferred(value ?? '')}
                    >
                        {props.paymentOptions.map(({ label, value }) => {
                            const { icon: Icon, description } =
                                paymentDetails[value] ?? paymentDetails.online;
                            const labelId = `checkout-method-${value}-label`;
                            const descriptionId = `checkout-method-${value}-description`;
                            return (
                                <label
                                    className="checkout-payment-method"
                                    key={value}
                                >
                                    <Radio
                                        value={value}
                                        className="checkout-payment-radio"
                                        aria-labelledby={labelId}
                                        aria-describedby={descriptionId}
                                    >
                                        <RadioIndicator className="checkout-payment-dot" />
                                    </Radio>
                                    <Icon aria-hidden="true" />
                                    <span>
                                        <strong id={labelId}>{label}</strong>
                                        <span
                                            className="checkout-muted"
                                            id={descriptionId}
                                        >
                                            {description}
                                        </span>
                                    </span>
                                </label>
                            );
                        })}
                    </RadioGroup>
                )}
                {stage === 'card' && !method && (
                    <p className="checkout-muted">
                        Payment is currently unavailable in this country.
                    </p>
                )}
                {stage === 'card' && demo && (
                    <>
                        <p className="checkout-muted">
                            Use the test card to confirm your order. This
                            checkout does not charge a real card.
                        </p>
                        <button
                            className="checkout-secondary"
                            type="button"
                            disabled={cardFilled}
                            onClick={() => setCardFilled(true)}
                        >
                            {cardFilled ? 'Test card filled' : 'Use test card'}
                        </button>
                        <div className="checkout-field-grid">
                            {testCard.map((field) => (
                                <div
                                    key={field.id}
                                    className={`checkout-field${'wide' in field ? ' checkout-field-wide' : ''}`}
                                >
                                    <label htmlFor={field.id}>
                                        {field.label}
                                    </label>
                                    <input
                                        id={field.id}
                                        value={cardFilled ? field.value : ''}
                                        readOnly
                                        autoComplete="off"
                                    />
                                </div>
                            ))}
                        </div>
                    </>
                )}
                {stage === 'otp' && (
                    <>
                        <p className="checkout-muted">
                            Use <strong>{demoCode}</strong> for this demo. No
                            code will be sent to your phone.
                        </p>
                        <div className="checkout-field checkout-code-field">
                            <label htmlFor="checkout-demo-code">
                                Demo verification code
                            </label>
                            <input
                                id="checkout-demo-code"
                                name="code"
                                autoComplete="off"
                                inputMode="numeric"
                                maxLength={6}
                                pattern="[0-9]{6}"
                                required
                                aria-invalid={!!errors.code}
                                aria-describedby={
                                    errors.code
                                        ? 'checkout-code-error'
                                        : undefined
                                }
                                value={form.data.code}
                                onChange={(event) =>
                                    form.setData(
                                        'code',
                                        event.target.value.replace(/\D/g, ''),
                                    )
                                }
                            />
                            {errors.code && (
                                <p
                                    className="checkout-error"
                                    id="checkout-code-error"
                                    role="alert"
                                >
                                    {errors.code}
                                </p>
                            )}
                        </div>
                    </>
                )}
                {(errors.payment || errors.checkout || errors.order_number) && (
                    <p className="checkout-error" role="alert">
                        {errors.payment ??
                            errors.checkout ??
                            errors.order_number}
                    </p>
                )}
            </form>
            <aside
                className="checkout-sidebar checkout-sidebar-sticky"
                aria-label="Order and delivery summary"
            >
                {selectedAddress && (
                    <ConfirmedAddress
                        address={selectedAddress}
                        editable={stage === 'card' && !form.processing}
                    />
                )}
                <CheckoutSummary {...props} action={action} />
            </aside>
        </div>
    );
}

function Processing({
    orderNumber,
    delay,
    orderUrl,
}: {
    orderNumber: string;
    delay: number;
    orderUrl: string | null;
}) {
    const [error, setError] = useState('');
    useEffect(() => {
        let active = true;
        let timer: number;
        function finish() {
            router.post(
                '/checkout/demo/complete',
                { order_number: orderNumber },
                {
                    preserveScroll: true,
                    onError: (errors) =>
                        setError(
                            Object.values(errors)[0] ??
                                'Couldn’t place your order.',
                        ),
                    onNetworkError: () => {
                        if (active)
                            setError('Reconnect and try checkout again.');
                        return false;
                    },
                    onSuccess: (page) => {
                        if (active && page.props.stage === 'processing') {
                            timer = window.setTimeout(finish, 1000);
                        }
                    },
                },
            );
        }
        timer = window.setTimeout(finish, Math.max(delay, 150));
        return () => {
            active = false;
            window.clearTimeout(timer);
        };
    }, [delay, orderNumber]);

    return (
        <section className="checkout-panel checkout-result" aria-live="polite">
            {!error && (
                <LoaderCircle aria-hidden="true" className="checkout-spinner" />
            )}
            <h2 id="checkout-stage-title" tabIndex={-1}>
                {error ? 'Payment status unavailable' : 'Payment pending'}
            </h2>
            {error ? (
                <>
                    <p className="checkout-error">{error}</p>
                    <Link
                        className="checkout-secondary"
                        href="/checkout?step=delivery"
                    >
                        Review checkout
                    </Link>
                </>
            ) : (
                <>
                    <p className="checkout-muted">
                        We’ll confirm your order when the test payment finishes.
                    </p>
                    {orderUrl && (
                        <Link href={orderUrl} className="checkout-text-action">
                            View order
                        </Link>
                    )}
                </>
            )}
        </section>
    );
}

function ReservationCountdown({
    expiresAt,
    serverTime,
}: {
    expiresAt: number;
    serverTime: number;
}) {
    const [seconds, setSeconds] = useState(() =>
        Math.max(0, Math.ceil((expiresAt - serverTime) / 1000)),
    );

    useEffect(() => {
        const deadline = performance.now() + expiresAt - serverTime;
        const tick = () => {
            const remaining = Math.max(
                0,
                Math.ceil((deadline - performance.now()) / 1000),
            );
            setSeconds(remaining);
            if (remaining === 0) {
                window.clearInterval(timer);
                router.reload();
            }
        };
        const timer = window.setInterval(tick, 250);

        return () => window.clearInterval(timer);
    }, [expiresAt, serverTime]);

    const minutes = Math.floor(seconds / 60);
    const remainder = String(seconds % 60).padStart(2, '0');

    return (
        <p className="checkout-reservation" role="timer" aria-live="off">
            <Clock aria-hidden="true" />
            Stock held for{' '}
            <span>
                {minutes}:{remainder}
            </span>
        </p>
    );
}

function useReleaseOnCheckoutExit(token: string, held: boolean) {
    useEffect(() => {
        if (!held) return;
        let sent = false;

        const release = (pathname: string) => {
            if (sent || pathname === '/checkout') return;

            const cookie = document.cookie
                .split('; ')
                .find((entry) => entry.startsWith('XSRF-TOKEN='));
            if (!cookie) return;

            sent = true;
            void fetch('/checkout/release', {
                method: 'POST',
                keepalive: true,
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-XSRF-TOKEN': decodeURIComponent(
                        cookie.slice('XSRF-TOKEN='.length),
                    ),
                },
                body: JSON.stringify({ order_number: token }),
            }).catch(() => {
                // The server still expires the unpaid hold if delivery fails.
            });
        };

        const stopListening = router.on('navigate', (event) => {
            release(new URL(event.detail.page.url, location.origin).pathname);
        });
        const onBack = () => release(location.pathname);
        const navigation = (window as Window & { navigation?: EventTarget })
            .navigation;
        const onNavigation = (event: Event) => {
            const visit = event as Event & {
                navigationType: string;
                destination: { url: string };
            };
            if (visit.navigationType !== 'reload') {
                release(new URL(visit.destination.url).pathname);
            }
        };
        navigation?.addEventListener('navigate', onNavigation);
        window.addEventListener('popstate', onBack);

        return () => {
            stopListening();
            navigation?.removeEventListener('navigate', onNavigation);
            window.removeEventListener('popstate', onBack);
        };
    }, [held, token]);

    useEffect(() => {
        const restore = (event: PageTransitionEvent) => {
            if (event.persisted) router.reload();
        };
        window.addEventListener('pageshow', restore);

        return () => window.removeEventListener('pageshow', restore);
    }, []);
}

export default function Checkout(props: CheckoutProps) {
    const { stage } = props;
    const { openBag } = useStorefront();
    const view = useRef<HTMLElement>(null);
    const previousStage = useRef(stage);
    useReleaseOnCheckoutExit(
        props.orderNumber,
        props.reservationExpiresAt !== null,
    );

    useEffect(() => {
        if (previousStage.current === stage) return;

        previousStage.current = stage;
        view.current
            ?.querySelector<HTMLElement>('#checkout-stage-title')
            ?.focus({ preventScroll: true });
    }, [stage]);

    let content: ReactNode;
    if (stage === 'unavailable') {
        content = (
            <section className="checkout-panel" role="status">
                <h2 id="checkout-stage-title" tabIndex={-1}>
                    Some items are unavailable
                </h2>
                <p className="checkout-muted">
                    Update your bag before continuing.
                </p>
                <button
                    className="checkout-secondary"
                    type="button"
                    onClick={openBag}
                >
                    Open shopping bag
                </button>
            </section>
        );
    } else if (stage === 'delivery') {
        content = <Delivery key={props.orderNumber} {...props} />;
    } else if (stage === 'expired' || stage === 'failed') {
        content = (
            <section className="checkout-panel checkout-result">
                <h2 id="checkout-stage-title" tabIndex={-1}>
                    {stage === 'expired'
                        ? 'Stock hold ended'
                        : 'Payment could not be completed'}
                </h2>
                <p className="checkout-muted">
                    Start a new checkout to check whether your items are still
                    available.
                </p>
                <Form
                    action="/checkout/restart"
                    method="post"
                    transform={() => ({ order_number: props.orderNumber })}
                >
                    {({ processing, errors }) => (
                        <>
                            <button
                                type="submit"
                                className="checkout-primary"
                                disabled={processing}
                            >
                                {processing
                                    ? 'Checking stock…'
                                    : 'Start a new checkout'}
                            </button>
                            {errors.checkout && (
                                <p role="alert" className="checkout-error">
                                    {errors.checkout}
                                </p>
                            )}
                        </>
                    )}
                </Form>
                {props.orderUrl && (
                    <Link
                        href={props.orderUrl}
                        className="checkout-text-action"
                    >
                        View order
                    </Link>
                )}
            </section>
        );
    } else if (stage === 'online') {
        content = <OnlinePending props={props} />;
    } else if (stage === 'processing') {
        content = (
            <Processing
                orderNumber={props.orderNumber}
                delay={props.processingDelay ?? 0}
                orderUrl={props.orderUrl}
            />
        );
    }

    return (
        <main id="main" tabIndex={-1} ref={view} className="checkout-page">
            <Head title="Checkout" />
            <header className="checkout-heading" data-storefront-translate="">
                <div className="checkout-title-row">
                    <h1>Checkout</h1>
                    {props.reservationExpiresAt !== null && (
                        <ReservationCountdown
                            key={props.orderNumber}
                            expiresAt={props.reservationExpiresAt}
                            serverTime={props.serverTime}
                        />
                    )}
                </div>
                <Progress stage={stage} />
            </header>
            {stage === 'card' || stage === 'otp' ? (
                <PaymentForm
                    key={`${props.orderNumber}-${stage}`}
                    props={props}
                />
            ) : (
                <div className="meridian-checkout-grid">
                    <div>{content}</div>
                    <aside
                        className="checkout-sidebar"
                        aria-label="Order and delivery summary"
                    >
                        <CheckoutSummary {...props} />
                    </aside>
                </div>
            )}
        </main>
    );
}
