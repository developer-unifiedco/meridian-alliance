import { router, useForm } from '@inertiajs/react';
import {
    AlertDialog,
    AlertDialogBackdrop,
    AlertDialogClose,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
} from '@ui-sdk/react/dialog';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { formatAddressStreet, type ShippingAddress } from '@/components/order-address';
import { phoneForInput } from '@/components/storefront/country-phone-field';
import {
    CustomerDeliveryFields,
    newDeliveryDraft,
    type DeliveryCountry,
    type DeliveryDraft,
} from '@/components/storefront/customer-delivery-fields';

export type SavedAddress = ShippingAddress & {
    [K in keyof DeliveryDraft]?: DeliveryDraft[K] | null;
} & {
    id: number;
    label: string;
    recipient_name?: string | null;
};

type AddressEditor = { mode: 'add' } | { mode: 'edit'; address: SavedAddress };

function AddressSummary({ address }: { address: SavedAddress }) {
    const street = formatAddressStreet(address);

    return (
        <address className="meridian-profile-address-summary">
            {address.recipient_name && <div>{address.recipient_name}</div>}
            {street && <div>{street}</div>}
            {address.city && <div>{address.city}</div>}
            {address.phone && <div>{address.phone}</div>}
            {address.landmark && (
                <div className="meridian-profile-help">Landmark: {address.landmark}</div>
            )}
        </address>
    );
}

export function SavedAddresses({
    addresses,
    countries,
    addressTypes,
    initialCountry,
}: {
    addresses: SavedAddress[];
    countries: DeliveryCountry[];
    addressTypes: string[];
    initialCountry: string | null;
}) {
    const [editor, setEditor] = useState<AddressEditor | null>(null);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const addressHeading = useRef<HTMLHeadingElement>(null);
    const returnFocus = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        if (editor || !returnFocus.current) return;
        const trigger = returnFocus.current;
        returnFocus.current = null;
        (trigger.isConnected ? trigger : addressHeading.current)?.focus({ preventScroll: true });
    }, [editor]);

    function openEditor(next: AddressEditor, trigger: HTMLButtonElement) {
        returnFocus.current = trigger;
        setStatus('');
        setEditor(next);
    }

    function deleteAddress(id: number) {
        setError('');
        return new Promise<void>((resolve, reject) => {
            function failed(message = 'Couldn’t delete this address. Try again.') {
                setError(message);
                reject(new Error(message));
            }

            router.delete(`/my-addresses/${id}`, {
                preserveScroll: true,
                errorBag: 'addressRemoval',
                onSuccess: () => {
                    setStatus('Address deleted.');
                    resolve();
                    requestAnimationFrame(() => addressHeading.current?.focus());
                },
                onError: (errors) => failed(errors.address),
                onCancel: () => resolve(),
                onHttpException: () => {
                    failed();
                    return false;
                },
                onNetworkError: () => {
                    failed();
                    return false;
                },
            });
        });
    }

    return (
        <section
            id="saved-addresses"
            className="meridian-profile-card meridian-profile-addresses"
            aria-labelledby="saved-address-heading"
        >
            <div className="meridian-profile-address-header">
                <h2 id="saved-address-heading" ref={addressHeading} tabIndex={-1}>
                    Saved addresses
                </h2>
                <button
                    type="button"
                    className="meridian-form-action"
                    aria-haspopup="dialog"
                    disabled={countries.length === 0}
                    onClick={(event) => openEditor({ mode: 'add' }, event.currentTarget)}
                >
                    <Plus size={17} aria-hidden="true" /> Add address
                </button>
            </div>
            {addresses.length ? (
                <ul className="meridian-profile-address-list" role="list">
                    {addresses.map((address) => {
                        const destination = [formatAddressStreet(address), address.city]
                            .filter(Boolean)
                            .join(', ');
                        const summary = `${address.label} address${destination ? `: ${destination}` : ''}`;
                        return (
                            <li className="meridian-profile-address-tile" key={address.id}>
                                <div className="meridian-profile-address-header">
                                    <p className="meridian-profile-address-label">{address.label}</p>
                                    <div className="meridian-profile-address-actions">
                                        <button
                                            type="button"
                                            className="meridian-profile-address-action meridian-profile-address-edit"
                                            disabled={countries.length === 0}
                                            aria-label={`Edit ${summary}`}
                                            aria-haspopup="dialog"
                                            onClick={(event) =>
                                                openEditor({ mode: 'edit', address }, event.currentTarget)
                                            }
                                        >
                                            <Pencil aria-hidden="true" /> Edit
                                        </button>
                                        <AlertDialog
                                            onOpenChange={(open) => {
                                                if (open) {
                                                    setError('');
                                                    setStatus('');
                                                }
                                            }}
                                            pendingAnnouncement="Deleting address…"
                                        >
                                            <AlertDialogTrigger
                                                className="meridian-profile-address-action meridian-profile-address-delete"
                                                disabled={addresses.length < 2}
                                                aria-label={`Delete ${summary}`}
                                                aria-describedby={
                                                    addresses.length === 1 ? 'saved-address-note' : undefined
                                                }
                                            >
                                                <Trash2 aria-hidden="true" />
                                            </AlertDialogTrigger>
                                            <AlertDialogBackdrop className="meridian-address-backdrop" />
                                            <AlertDialogContent className="meridian-profile-card meridian-profile-delete-dialog">
                                                <AlertDialogTitle>Delete address?</AlertDialogTitle>
                                                <AlertDialogDescription className="meridian-profile-help">
                                                    This address will be removed from your saved addresses.
                                                </AlertDialogDescription>
                                                <div className="meridian-address-delete-summary">
                                                    <p className="meridian-profile-address-label">
                                                        {address.label}
                                                    </p>
                                                    <AddressSummary address={address} />
                                                </div>
                                                {error && (
                                                    <p role="alert" className="meridian-form-error">
                                                        {error}
                                                    </p>
                                                )}
                                                <div className="meridian-profile-actions">
                                                    <AlertDialogClose className="meridian-form-button meridian-form-button-outline">
                                                        Cancel
                                                    </AlertDialogClose>
                                                    <AlertDialogClose
                                                        className="meridian-form-button meridian-profile-delete-confirm"
                                                        value="confirm"
                                                        data-agent-confirm="Removes this saved delivery address."
                                                        action={() => deleteAddress(address.id)}
                                                    >
                                                        Delete
                                                    </AlertDialogClose>
                                                </div>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                </div>
                                <AddressSummary address={address} />
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <p className="meridian-profile-help">
                    Add a full delivery address so it’s ready at checkout.
                </p>
            )}
            {addresses.length === 1 && (
                <p id="saved-address-note" className="meridian-profile-help">
                    Keep at least one saved address.
                </p>
            )}
            <p role="status" className="meridian-profile-status">{status}</p>
            {editor && (
                <AddressForm
                    address={editor.mode === 'edit' ? editor.address : undefined}
                    countries={countries}
                    addressTypes={addressTypes}
                    initialCountry={initialCountry}
                    onClose={() => setEditor(null)}
                    onSaved={() => {
                        setStatus('Address saved');
                        setEditor(null);
                    }}
                />
            )}
        </section>
    );
}

function AddressForm({
    address,
    countries,
    addressTypes,
    initialCountry,
    onClose,
    onSaved,
}: {
    address?: SavedAddress;
    countries: DeliveryCountry[];
    addressTypes: string[];
    initialCountry: string | null;
    onClose: () => void;
    onSaved: () => void;
}) {
    const draft = newDeliveryDraft(
        countries,
        address ? (address.country_code ?? 'QA') : initialCountry,
        address,
    );
    const plan = countries.find(({ value }) => value === draft.country_code);
    const form = useForm({
        ...draft,
        phone: phoneForInput(draft.phone, plan?.callingCode),
        recipient_name: address?.recipient_name ?? '',
        address_type: address?.label ?? addressTypes[0] ?? '',
    });
    const element = useRef<HTMLFormElement>(null);
    const [failure, setFailure] = useState('');
    const [focusError, setFocusError] = useState(false);
    const [confirmDiscard, setConfirmDiscard] = useState(false);

    useEffect(() => {
        if (!form.isDirty) return;
        function warnBeforeLeaving(event: BeforeUnloadEvent) {
            event.preventDefault();
            event.returnValue = '';
        }
        window.addEventListener('beforeunload', warnBeforeLeaving);
        return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
    }, [form.isDirty]);

    useEffect(() => {
        if (!focusError) return;
        element.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
        setFocusError(false);
    }, [focusError]);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!form.isDirty || form.processing) return;
        setFailure('');

        function failed() {
            setFailure('Couldn’t save this address. Try again.');
            return false;
        }

        form.submit(address ? 'put' : 'post', address ? `/my-addresses/${address.id}` : '/my-addresses', {
            preserveScroll: true,
            errorBag: address ? 'addressUpdate' : 'addressAddition',
            onSuccess: onSaved,
            onError: () => setFocusError(true),
            onHttpException: failed,
            onNetworkError: failed,
        });
    }

    function changeDetails(key: 'recipient_name' | 'address_type', value: string) {
        form.setData(key, value);
        form.clearErrors(key);
        setFailure('');
    }

    return (
        <Dialog
            defaultOpen
            modal
            closeOnOutsidePress={!form.isDirty && !form.processing}
            onOpenChange={(open, details) => {
                if (open) return;
                if (form.processing || form.isDirty) {
                    details.cancel();
                    if (!form.processing) setConfirmDiscard(true);
                } else {
                    onClose();
                }
            }}
        >
            <DialogBackdrop className="meridian-address-backdrop" />
            <DialogContent className="meridian-address-dialog" initialFocus="#address-type">
                <form
                    ref={element}
                    className="meridian-address-form"
                    noValidate
                    onSubmit={submit}
                    aria-busy={form.processing}
                    aria-labelledby="address-editor-heading"
                >
                    <header className="meridian-address-dialog-header">
                        <DialogTitle id="address-editor-heading">
                            {address ? 'Edit address' : 'Add address'}
                        </DialogTitle>
                        <DialogClose
                            type="button"
                            className="meridian-profile-address-action"
                            disabled={form.processing}
                            aria-label="Close address editor"
                        >
                            <X aria-hidden="true" />
                        </DialogClose>
                    </header>
                    <div className="meridian-address-dialog-body">
                        <div className="meridian-form-field meridian-address-type">
                            <label htmlFor="address-type">Address type</label>
                            <ChoiceDropdown
                                id="address-type"
                                label="Address type"
                                className="meridian-form-input"
                                required
                                searchable={false}
                                disabled={form.processing}
                                value={form.data.address_type}
                                options={addressTypes.map((label) => ({ value: label, label }))}
                                onChange={(value) => changeDetails('address_type', value)}
                                aria-invalid={!!form.errors.address_type}
                                aria-describedby={form.errors.address_type ? 'address-type-error' : undefined}
                            />
                            {form.errors.address_type && (
                                <p id="address-type-error" className="meridian-form-error">
                                    {form.errors.address_type}
                                </p>
                            )}
                        </div>
                        <CustomerDeliveryFields
                            addressBook
                            countries={countries}
                            data={form.data}
                            errors={form.errors}
                            readOnly={form.processing}
                            recipient={
                                <div className="meridian-form-field">
                                    <label htmlFor="address-recipient">Recipient name</label>
                                    <input
                                        id="address-recipient"
                                        name="recipient_name"
                                        className="meridian-form-input"
                                        autoComplete="shipping name"
                                        maxLength={150}
                                        required
                                        readOnly={form.processing}
                                        value={form.data.recipient_name}
                                        onChange={(event) => changeDetails('recipient_name', event.target.value)}
                                        aria-invalid={!!form.errors.recipient_name}
                                        aria-describedby={form.errors.recipient_name ? 'address-recipient-error' : undefined}
                                    />
                                    {form.errors.recipient_name && (
                                        <p id="address-recipient-error" className="meridian-form-error">
                                            {form.errors.recipient_name}
                                        </p>
                                    )}
                                </div>
                            }
                            onChange={(next) => {
                                const countryChanged = next.country_code !== form.data.country_code;
                                const changed = (Object.keys(next) as (keyof DeliveryDraft)[]).filter(
                                    (key) => form.errors[key] && (countryChanged || next[key] !== form.data[key]),
                                );
                                form.setData({ ...form.data, ...next });
                                if (changed.length) form.clearErrors(...changed);
                                setFailure('');
                            }}
                        />
                        {failure && <p role="alert" className="meridian-form-error">{failure}</p>}
                    </div>
                    <footer className="meridian-address-dialog-footer meridian-profile-actions">
                        <DialogClose
                            type="button"
                            className="meridian-form-button meridian-form-button-outline"
                            disabled={form.processing}
                        >
                            Cancel
                        </DialogClose>
                        <button
                            type="submit"
                            className="meridian-form-button"
                            disabled={!form.isDirty || form.processing}
                        >
                            {form.processing ? 'Saving…' : 'Save address'}
                        </button>
                    </footer>
                </form>
                <AlertDialog
                    open={confirmDiscard}
                    onOpenChange={(open, details) => {
                        if (!open && details.returnValue === 'confirm') onClose();
                        else setConfirmDiscard(open);
                    }}
                >
                    <AlertDialogBackdrop className="meridian-address-backdrop" />
                    <AlertDialogContent className="meridian-profile-card meridian-profile-delete-dialog">
                        <AlertDialogTitle>Discard changes?</AlertDialogTitle>
                        <AlertDialogDescription className="meridian-profile-help">
                            Your changes to this address will be lost.
                        </AlertDialogDescription>
                        <div className="meridian-profile-actions">
                            <AlertDialogClose className="meridian-form-button meridian-form-button-outline">
                                Keep editing
                            </AlertDialogClose>
                            <AlertDialogClose
                                className="meridian-form-button meridian-profile-delete-confirm"
                                data-agent-confirm="Discards the unsaved changes to this address."
                                value="confirm"
                            >
                                Discard
                            </AlertDialogClose>
                        </div>
                    </AlertDialogContent>
                </AlertDialog>
            </DialogContent>
        </Dialog>
    );
}
