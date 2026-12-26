import { Head, router, useForm } from '@inertiajs/react';
import {
    AlertDialog,
    AlertDialogBackdrop,
    AlertDialogClose,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
} from '@ui-sdk/react/alert-dialog';
import { Button } from '@ui-sdk/react/button';
import { Radio, RadioGroup, RadioIndicator } from '@ui-sdk/react/radio';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { CircleAlert, Clock, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { MoneyInput } from '@/components/money-input';
import { useWarehouseDraft } from '@/hooks/use-warehouse-draft';
import { deliveryEstimateLabel } from '@/lib/delivery';

type Country = { code: string; name: string; currency: string };
type CountryStatus = Country & {
    active: boolean;
    enabled: boolean;
    hasRate: boolean;
};
type Area = {
    match_key: string;
    name: string;
    name_ar: string | null;
    fee: string;
};
type AreaRow = Area & { id: number };
type Coverage = 'whole' | 'areas';
type Settings = {
    delivery_fee: string | null;
    free_delivery_threshold: string | null;
    delivery_min_days: number | null;
    delivery_max_days: number | null;
    areas: Area[];
};
type Props = {
    country: CountryStatus;
    settings: Settings;
};
type Confirmation = 'turn-off' | 'discard';

const settingsPath = '/admin/delivery-settings';
const inputClass = 'delivery-input';
const coverageOptions = [
    { value: 'whole', label: 'Whole country, one rate' },
    { value: 'areas', label: 'Only selected areas' },
] as const;
const estimateFields = [
    ['delivery_min_days', 'Earliest day'],
    ['delivery_max_days', 'Latest day'],
] as const;

function settingsForForm(settings: Settings) {
    return {
        coverage: (settings.delivery_fee === null ? 'areas' : 'whole') as Coverage,
        delivery_fee: settings.delivery_fee ?? '',
        freeDelivery: settings.free_delivery_threshold !== null,
        free_delivery_threshold: settings.free_delivery_threshold ?? '',
        delivery_min_days: settings.delivery_min_days?.toString() ?? '',
        delivery_max_days: settings.delivery_max_days?.toString() ?? '',
        areas: settings.areas.map((area, id): AreaRow => ({ ...area, id })),
    };
}

function countryStatus(country: CountryStatus) {
    if (!country.hasRate) return 'Setup needed';
    return country.active && country.enabled ? 'Delivering' : 'Off';
}

function Field({
    id,
    label,
    error,
    compact,
    children,
}: {
    id: string;
    label: string;
    error?: string;
    compact?: boolean;
    children: ReactNode;
}) {
    return (
        <div className="delivery-field">
            <label htmlFor={id} className={compact ? 'delivery-table-label' : undefined}>
                {label}
            </label>
            {children}
            {error && (
                <p id={id + '-error'} className="delivery-error" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}

function errorAttributes(id: string, error?: string) {
    return error ? { 'aria-invalid': true, 'aria-describedby': id + '-error' } : {};
}

function PriceField({
    id,
    label,
    currency,
    value,
    onChange,
    disabled,
    error,
    compact,
}: {
    id: string;
    label: string;
    currency: string;
    value: string;
    onChange: (value: string) => void;
    disabled: boolean;
    error?: string;
    compact?: boolean;
}) {
    return (
        <Field id={id} label={label} error={error} compact={compact}>
            <div className="delivery-price">
                <span aria-hidden="true">{currency}</span>
                <MoneyInput
                    id={id}
                    name={id}
                    className={inputClass}
                    min={0}
                    max={9999999.99}
                    value={value}
                    onValueChange={onChange}
                    disabled={disabled}
                    {...errorAttributes(id, error)}
                />
            </div>
        </Field>
    );
}

const zoneField = { field: 'match_key', label: 'Zone', cell: 'zone' } as const;
const areaFields = [
    { field: 'name', label: 'Area (English)', cell: 'english' },
    { field: 'name_ar', label: 'Area (Arabic)', cell: 'arabic' },
] as const;

function DeliveryAreaRow({
    area,
    index,
    qatar,
    currency,
    disabled,
    errors,
    onFocusChange,
    onEdit,
    onRemove,
}: {
    area: AreaRow;
    index: number;
    qatar: boolean;
    currency: string;
    disabled: boolean;
    errors: Record<string, string | undefined>;
    onFocusChange: (id: number | null) => void;
    onEdit: (field: keyof Area, value: string) => void;
    onRemove: () => void;
}) {
    const fields = qatar ? [zoneField, ...areaFields] : areaFields;

    return (
        <tr
            onFocus={() => onFocusChange(area.id)}
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) onFocusChange(null);
            }}
        >
            {fields.map(({ field, label, cell }) => {
                const id = `area-${area.id}-${field}`;
                const error = errors[`areas.${index}.${field}`];
                const arabic = field === 'name_ar';
                const zone = field === 'match_key';

                return (
                    <td key={field} data-cell={cell}>
                        <Field id={id} label={label} error={error} compact>
                            <input
                                id={id}
                                name={`areas[${index}][${field}]`}
                                className={inputClass}
                                disabled={disabled}
                                dir={arabic ? 'rtl' : undefined}
                                lang={arabic ? 'ar' : undefined}
                                inputMode={zone ? 'numeric' : undefined}
                                maxLength={zone ? 10 : 120}
                                value={area[field] ?? ''}
                                onChange={(event) => onEdit(field, event.target.value)}
                                {...errorAttributes(id, error)}
                            />
                        </Field>
                    </td>
                );
            })}
            <td data-cell="rate">
                <PriceField
                    id={`area-${area.id}-fee`}
                    label="Rate"
                    currency={currency}
                    value={area.fee}
                    onChange={(value) => onEdit('fee', value)}
                    error={errors[`areas.${index}.fee`]}
                    disabled={disabled}
                    compact
                />
            </td>
            <td data-cell="remove">
                <Button
                    type="button"
                    className="delivery-remove"
                    aria-label={'Remove ' + (area.name || 'area ' + (index + 1))}
                    disabled={disabled}
                    onClick={onRemove}
                >
                    <Trash2 size={17} aria-hidden="true" />
                </Button>
            </td>
        </tr>
    );
}

export default function DeliverySettings(props: Props) {
    return <CountryDeliverySettings key={props.country.code} {...props} />;
}

function CountryDeliverySettings({ country, settings }: Props) {
    const form = useForm(settingsForForm(settings));
    const formElement = useRef<HTMLFormElement>(null);
    const focusSaveError = useRef(false);
    const dialogTrigger = useRef<HTMLElement>(null);
    const nextAreaId = useRef(settings.areas.length);
    const addAreaButton = useRef<HTMLButtonElement>(null);
    const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const [notice, setNotice] = useState('');
    const [failure, setFailure] = useState('');
    const [saveFailure, setSaveFailure] = useState('');
    const [search, setSearch] = useState('');
    const [focusedArea, setFocusedArea] = useState<number | null>(null);
    const [removedArea, setRemovedArea] = useState<{
        area: AreaRow;
        index: number;
    } | null>(null);
    const errors: Record<string, string | undefined> = form.errors;
    const qatar = country.code === 'QA';
    const busy = form.processing || updatingStatus;
    const wholeCountry = form.data.coverage === 'whole';
    const status = countryStatus(country);
    useWarehouseDraft(form.isDirty, busy);
    const minDays = form.data.delivery_min_days === '' ? null : Number(form.data.delivery_min_days);
    const maxDays = form.data.delivery_max_days === '' ? null : Number(form.data.delivery_max_days);
    const timeError =
        minDays !== null && maxDays !== null && maxDays < minDays
            ? 'The latest day must be the same as or after the earliest day.'
            : undefined;
    const estimate =
        minDays !== null &&
        maxDays !== null &&
        Number.isInteger(minDays) &&
        Number.isInteger(maxDays) &&
        minDays >= 0 &&
        maxDays <= 365 &&
        !timeError
            ? deliveryEstimateLabel({ min: minDays, max: maxDays })
            : null;
    const query = search.trim().toLowerCase();
    const visibleAreas = form.data.areas
        .map((area, index) => ({ area, index }))
        .filter(
            ({ area }) =>
                area.id === focusedArea ||
                [area.name, area.name_ar, area.match_key].some((value) =>
                    value?.toLowerCase().includes(query),
                ),
        );

    useEffect(() => {
        if (!form.isDirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [form.isDirty]);

    useEffect(() => {
        if (form.processing || !focusSaveError.current) return;
        focusSaveError.current = false;
        formElement.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)')?.focus();
    }, [form.errors, form.processing]);

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!form.isDirty || busy) return;
        if (timeError) {
            document.getElementById('delivery_max_days')?.focus();
            return;
        }
        setSaveFailure('');
        form.transform(({ areas, freeDelivery, ...data }) => ({
            ...data,
            delivery_fee: data.coverage === 'whole' ? data.delivery_fee : null,
            free_delivery_enabled: freeDelivery,
            free_delivery_threshold: freeDelivery ? data.free_delivery_threshold : null,
            areas: areas.map(({ id: _id, ...area }) => area),
        }));
        const failed = () => {
            setSaveFailure('Delivery settings could not be saved. Try again.');
            return false;
        };
        form.put(settingsPath + '/' + country.code, {
            preserveScroll: true,
            onSuccess: (page) => {
                const saved = settingsForForm(page.props.settings as Settings);
                nextAreaId.current = saved.areas.length;
                form.setData(saved);
                form.setDefaults(saved);
                setRemovedArea(null);
                setNotice('');
            },
            onError: () => {
                focusSaveError.current = true;
                setSearch('');
            },
            onHttpException: failed,
            onNetworkError: failed,
        });
    }

    function updateStatus(enabled: boolean) {
        setNotice('');
        setFailure('');
        setUpdatingStatus(true);
        const failed = () => {
            setFailure('Delivery status could not be updated. Try again.');
            return false;
        };
        router.patch(
            settingsPath + '/' + country.code + '/status',
            {
                delivery_enabled: enabled,
            },
            {
                only: ['country'],
                preserveState: true,
                preserveScroll: true,
                onSuccess: (page) => {
                    const updated = page.props.country as CountryStatus;
                    const message = `Delivery turned ${enabled ? 'on' : 'off'}.`;
                    setNotice(
                        enabled && !updated.hasRate
                            ? message + ' Add a rate or an area to start delivering.'
                            : message,
                    );
                },
                onError: (errors) => { if (!errors.warehouse) failed(); },
                onHttpException: failed,
                onNetworkError: failed,
                onFinish: () => setUpdatingStatus(false),
            },
        );
    }

    function ask(question: Confirmation, trigger: HTMLElement | null) {
        dialogTrigger.current = trigger;
        setConfirmation(question);
    }

    function discard() {
        form.resetAndClearErrors();
        setSaveFailure('');
        setRemovedArea(null);
        setSearch('');
    }

    function confirm() {
        if (!confirmation) return;
        if (confirmation === 'turn-off') updateStatus(false);
        if (confirmation === 'discard') {
            discard();
            requestAnimationFrame(() => document.getElementById('delivery-settings-country')?.focus());
        }
    }

    function editArea(index: number, field: keyof Area, value: string) {
        form.setData(
            'areas',
            form.data.areas.map((area, current) => (current === index ? { ...area, [field]: value } : area)),
        );
        form.clearErrors(`areas.${index}.${field}`);
    }

    function addArea() {
        const id = nextAreaId.current++;
        setSearch('');
        form.setData('areas', [...form.data.areas, { id, name: '', name_ar: '', fee: '', match_key: '' }]);
        requestAnimationFrame(() =>
            document.getElementById(`area-${id}-${qatar ? 'match_key' : 'name'}`)?.focus(),
        );
    }

    function removeArea(area: AreaRow, index: number) {
        setRemovedArea({ area, index });
        setFocusedArea(null);
        form.setData(
            'areas',
            form.data.areas.filter(({ id }) => id !== area.id),
        );
        const errorKeys = Object.keys(form.errors) as (keyof typeof form.errors)[];
        form.clearErrors(...errorKeys.filter((key) => key === 'areas' || key.startsWith('areas.')));
        requestAnimationFrame(() => document.getElementById('delivery-undo-area')?.focus());
    }

    function undo() {
        if (!removedArea || form.data.areas.length >= 250) return;
        const { area, index } = removedArea;
        const areas = [...form.data.areas];
        areas.splice(index, 0, area);
        form.setData('areas', areas);
        setRemovedArea(null);
        setSearch('');
        requestAnimationFrame(() => document.getElementById(`area-${area.id}-name`)?.focus());
    }

    return (
        <div className="cms-admin admin-delivery-settings" data-admin-page-motion="off">
            <Head title="Delivery settings" />
            <h1 className="delivery-page-title">Delivery settings</h1>

            <div className="delivery-workspace">
                <aside
                    className="delivery-panel delivery-countries"
                    aria-labelledby="delivery-status-title"
                >
                    <h2 id="delivery-status-title">Delivery status</h2>
                    <div className="delivery-country-row">
                        <div className="delivery-country-label">
                            <label htmlFor="delivery-enabled" className="delivery-country-name">Enable delivery</label>
                            <span className="delivery-country-status" data-state={status}>{status}</span>
                        </div>
                        <Switch
                            id="delivery-enabled"
                            className="delivery-switch"
                            checked={country.enabled}
                            readOnly={busy}
                            onCheckedChange={(enabled, details) => {
                                details.cancel();
                                if (enabled) updateStatus(true);
                                else ask('turn-off', document.activeElement as HTMLElement);
                            }}
                        >
                            <SwitchThumb className="delivery-switch-thumb" />
                        </Switch>
                    </div>
                    <div className="delivery-country-notice" role="status">
                        {notice}
                    </div>
                    {failure && (
                        <p className="delivery-error delivery-country-notice" role="alert">
                            {failure}
                        </p>
                    )}
                </aside>

                <form
                    className="delivery-editor"
                    ref={formElement}
                    onSubmit={save}
                    autoComplete="off"
                    noValidate
                >
                    <div className="delivery-panel">
                        <header className="delivery-editor-header">
                            <h2 id="delivery-settings-country" tabIndex={-1}>
                                {country.name}
                            </h2>
                            <span className="delivery-currency">{country.currency}</span>
                        </header>
                        <section className="delivery-section" aria-labelledby="delivery-coverage-title">
                            <h3 id="delivery-coverage-title">Coverage and charges</h3>
                            {!country.active && (
                                <p className="delivery-hint">This country is hidden on the storefront.</p>
                            )}
                            {!country.hasRate && (
                                <p className="delivery-setup">
                                    <CircleAlert aria-hidden="true" size={17} />
                                    <span>
                                        <strong>Setup needed</strong>{' '}
                                        <button
                                            type="button"
                                            onClick={() =>
                                                (wholeCountry
                                                    ? document.getElementById('delivery_fee')
                                                    : addAreaButton.current
                                                )?.focus()
                                            }
                                        >
                                            Add a rate or an area
                                        </button>
                                    </span>
                                </p>
                            )}
                            <RadioGroup
                                className="delivery-choices"
                                aria-label="Coverage"
                                value={form.data.coverage}
                                disabled={busy}
                                onValueChange={(value) => {
                                    form.setData('coverage', value === 'whole' ? 'whole' : 'areas');
                                    form.clearErrors('delivery_fee');
                                }}
                            >
                                {coverageOptions.map(({ value, label }) => (
                                    <label key={value} className="delivery-choice">
                                        <Radio className="delivery-radio" value={value}>
                                            <RadioIndicator className="delivery-radio-dot" />
                                        </Radio>
                                        {label}
                                    </label>
                                ))}
                            </RadioGroup>
                            {wholeCountry && (
                                <div className="delivery-standard">
                                    <PriceField
                                        id="delivery_fee"
                                        label="Standard rate"
                                        currency={country.currency}
                                        value={form.data.delivery_fee}
                                        onChange={(value) => {
                                            form.setData('delivery_fee', value);
                                            form.clearErrors('delivery_fee');
                                        }}
                                        error={errors.delivery_fee}
                                        disabled={busy}
                                    />
                                </div>
                            )}
                            <p className="delivery-hint">A rate of 0 means free delivery.</p>
                            <div className="delivery-free">
                                <Switch
                                    id="delivery-free-toggle"
                                    className="delivery-switch"
                                    checked={form.data.freeDelivery}
                                    disabled={busy}
                                    onCheckedChange={(checked) => {
                                        form.setData('freeDelivery', checked);
                                        form.clearErrors('free_delivery_threshold');
                                    }}
                                >
                                    <SwitchThumb className="delivery-switch-thumb" />
                                </Switch>
                                <label htmlFor="delivery-free-toggle">Free delivery above</label>
                                {form.data.freeDelivery && (
                                    <PriceField
                                        id="free_delivery_threshold"
                                        label="Order subtotal threshold"
                                        currency={country.currency}
                                        value={form.data.free_delivery_threshold}
                                        onChange={(value) => {
                                            form.setData('free_delivery_threshold', value);
                                            form.clearErrors('free_delivery_threshold');
                                        }}
                                        error={errors.free_delivery_threshold}
                                        disabled={busy}
                                        compact
                                    />
                                )}
                            </div>
                        </section>

                        <section className="delivery-section" aria-labelledby="delivery-areas-title">
                            <div className="delivery-section-heading">
                                <div>
                                    <h3 id="delivery-areas-title">Area rates</h3>
                                    {(wholeCountry || qatar) && (
                                        <p className="delivery-hint">
                                            {wholeCountry
                                                ? 'Area rates override the standard rate.'
                                                : 'The address zone number determines the rate.'}
                                        </p>
                                    )}
                                </div>
                                <Button
                                    type="button"
                                    ref={addAreaButton}
                                    className="cms-button"
                                    onClick={addArea}
                                    disabled={busy || form.data.areas.length >= 250}
                                >
                                    <Plus aria-hidden="true" size={16} /> Add area
                                </Button>
                            </div>
                            {(form.data.areas.length >= 8 || search) && (
                                <div className="delivery-area-search">
                                    <Search size={16} aria-hidden="true" />
                                    <input
                                        type="search"
                                        name="area_search"
                                        aria-label="Search areas"
                                        placeholder="Search areas…"
                                        className={inputClass}
                                        value={search}
                                        onChange={(event) => setSearch(event.target.value)}
                                    />
                                </div>
                            )}
                            {errors.areas && (
                                <p role="alert" className="delivery-error">
                                    {errors.areas}
                                </p>
                            )}
                            {removedArea && (
                                <div className="delivery-undo">
                                    <span role="status">{removedArea.area.name || 'Area'} removed.</span>
                                    <button
                                        id="delivery-undo-area"
                                        type="button"
                                        onClick={undo}
                                        disabled={busy || form.data.areas.length >= 250}
                                    >
                                        Undo
                                    </button>
                                </div>
                            )}
                            {form.data.areas.length === 0 ? (
                                <p className="delivery-empty">No areas yet. Add your first area.</p>
                            ) : visibleAreas.length === 0 ? (
                                <p className="delivery-empty">No areas match your search.</p>
                            ) : (
                                <table
                                    className="delivery-areas"
                                    aria-label="Area rates"
                                    data-zones={qatar || undefined}
                                >
                                    <thead>
                                        <tr>
                                            {qatar && <th scope="col">Zone</th>}
                                            <th scope="col">Area (English)</th>
                                            <th scope="col">Area (Arabic)</th>
                                            <th scope="col">Rate</th>
                                            <th scope="col">
                                                <span className="sr-only">Actions</span>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {visibleAreas.map(({ area, index }) => (
                                            <DeliveryAreaRow
                                                key={area.id}
                                                area={area}
                                                index={index}
                                                qatar={qatar}
                                                currency={country.currency}
                                                disabled={busy}
                                                errors={errors}
                                                onFocusChange={setFocusedArea}
                                                onEdit={(field, value) => editArea(index, field, value)}
                                                onRemove={() => removeArea(area, index)}
                                            />
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </section>

                        <section className="delivery-section" aria-labelledby="delivery-estimate-title">
                            <h3 id="delivery-estimate-title">Delivery time</h3>
                            <div className="delivery-time-fields">
                                {estimateFields.map(([name, label]) => {
                                    const error =
                                        (name === 'delivery_max_days' ? timeError : undefined) ??
                                        errors[name];
                                    return (
                                        <Field key={name} id={name} label={label} error={error}>
                                            <input
                                                className={inputClass}
                                                id={name}
                                                name={name}
                                                type="number"
                                                inputMode="numeric"
                                                min={0}
                                                max={365}
                                                step={1}
                                                value={form.data[name]}
                                                disabled={busy}
                                                onChange={(event) => {
                                                    form.setData(name, event.target.value);
                                                    form.clearErrors(
                                                        'delivery_min_days',
                                                        'delivery_max_days',
                                                    );
                                                }}
                                                {...errorAttributes(name, error)}
                                            />
                                        </Field>
                                    );
                                })}
                            </div>
                            {estimate ? (
                                <p className="delivery-preview" role="status">
                                    <Clock size={16} aria-hidden="true" />
                                    <span>
                                        Customers see{' '}
                                        <strong>
                                            {estimate === 'Same day'
                                                ? 'Same-day delivery'
                                                : 'Delivery in ' + estimate}
                                        </strong>
                                    </span>
                                </p>
                            ) : (
                                !timeError && (
                                    <p className="delivery-hint">
                                        Set both days to show customers a delivery estimate.
                                    </p>
                                )
                            )}
                        </section>
                    </div>
                    <footer className="delivery-save-bar">
                        <div>
                            <p role="status">
                                {form.isDirty
                                    ? 'Unsaved changes'
                                    : form.recentlySuccessful
                                      ? 'Delivery settings saved.'
                                      : 'All changes saved'}
                            </p>
                            {saveFailure && (
                                <p className="delivery-error" role="alert">
                                    {saveFailure}
                                </p>
                            )}
                        </div>
                        <div className="delivery-save-actions">
                            <Button
                                type="button"
                                className="cms-button"
                                disabled={!form.isDirty || busy}
                                onClick={(event) => ask('discard', event.currentTarget)}
                            >
                                Discard
                            </Button>
                            <Button type="submit" className="cms-primary" disabled={!form.isDirty || busy}>
                                {form.processing ? 'Saving…' : 'Save'}
                            </Button>
                        </div>
                    </footer>
                </form>
            </div>

            <AlertDialog
                open={confirmation !== null}
                onOpenChange={(open) => {
                    if (!open) setConfirmation(null);
                }}
            >
                <AlertDialogBackdrop className="admin-modal-backdrop" />
                <AlertDialogContent
                    className="admin-glass-dialog delivery-confirm"
                    finalFocus={() => dialogTrigger.current}
                >
                    <AlertDialogTitle className="admin-dialog-title">
                        {confirmation === 'turn-off'
                            ? `Turn off delivery in ${country.name}?`
                            : 'Discard unsaved changes?'}
                    </AlertDialogTitle>
                    <AlertDialogDescription className="delivery-hint">
                        {confirmation === 'turn-off'
                            ? 'Customers in this country will be unable to check out while delivery is off.'
                            : `Your edits for ${country.name} will be lost.`}
                    </AlertDialogDescription>
                    <div className="delivery-save-actions">
                        <AlertDialogClose className="cms-button">
                            {confirmation === 'turn-off' ? 'Cancel' : 'Keep editing'}
                        </AlertDialogClose>
                        <AlertDialogClose className="cms-primary" action={confirm}>
                            {confirmation === 'turn-off' ? 'Turn off delivery' : 'Discard changes'}
                        </AlertDialogClose>
                    </div>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
