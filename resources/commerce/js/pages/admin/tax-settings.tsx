import { Head, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Textarea } from '@ui-sdk/react/textarea';
import { useRef, type FormEvent } from 'react';

type Settings = {
    tax_enabled: boolean;
    tax_name: string | null;
    tax_purpose: string | null;
    tax_rate: string | null;
};

const inputClass = 'admin-glass-input min-h-11 w-full rounded-xl px-3 text-sm';
const errorClass = 'block text-sm text-admin-danger';

export default function TaxSettings({ settings, registrationConfirmed }: { settings: Settings; registrationConfirmed: boolean }) {
    const formElement = useRef<HTMLFormElement>(null);
    const form = useForm({
        tax_enabled: settings.tax_enabled,
        tax_name: settings.tax_name ?? '',
        tax_purpose: settings.tax_purpose ?? '',
        tax_rate: settings.tax_rate ?? '',
    });

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.put('/admin/tax-settings', {
            preserveScroll: true,
            onError: () =>
                requestAnimationFrame(() =>
                    formElement.current
                        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
                        ?.focus(),
                ),
        });
    }

    return (
        <div className="cms-admin mx-auto w-full max-w-3xl">
            <Head title="Tax settings" />
            <header className="cms-toolbar">
                <h1>Tax settings</h1>
            </header>
            <form ref={formElement} onSubmit={save} className="grid gap-4">
                <section
                    className="cms-panel space-y-4"
                    aria-labelledby="tax-collection-title"
                >
                    <div className="flex items-center justify-between gap-4">
                        <div className="space-y-1">
                            <h2 id="tax-collection-title">
                                <label
                                    htmlFor="tax-enabled"
                                    className="cursor-pointer"
                                >
                                    Collect tax
                                </label>
                            </h2>
                            <p
                                id="tax-collection-help"
                                className="text-sm text-admin-muted"
                            >
                                {registrationConfirmed
                                    ? 'Applies to the merchandise subtotal at checkout.'
                                    : 'VAT is off until Meridian confirms its registration.'}
                            </p>
                        </div>
                        <Switch
                            id="tax-enabled"
                            name="tax_enabled"
                            checked={form.data.tax_enabled}
                            disabled={form.processing || !registrationConfirmed}
                            aria-describedby="tax-collection-help"
                            onCheckedChange={(checked) =>
                                form.setData('tax_enabled', checked)
                            }
                            className="group relative flex h-11 w-[3.25rem] shrink-0 cursor-pointer items-center rounded-full px-1.5 before:absolute before:inset-x-0 before:inset-y-2 before:rounded-full before:border before:border-admin-muted before:bg-[var(--pill-bg)] data-checked:before:border-admin-selected data-checked:before:bg-admin-selected"
                        >
                            <SwitchThumb className="relative size-4 rounded-full bg-admin-muted group-data-checked:translate-x-6 group-data-checked:bg-admin-on-selected motion-safe:transition-transform rtl:group-data-checked:-translate-x-6" />
                        </Switch>
                    </div>
                    <div className="grid gap-4 border-t border-admin-line pt-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
                        <Field
                            name="tax_name"
                            className="min-w-0 space-y-1.5"
                            invalid={Boolean(form.errors.tax_name)}
                        >
                            <FieldLabel className="block text-sm font-medium">
                                Tax name
                            </FieldLabel>
                            <Input
                                className={inputClass}
                                autoComplete="off"
                                maxLength={80}
                                required={form.data.tax_enabled}
                                disabled={form.processing}
                                value={form.data.tax_name}
                                onValueChange={(value) =>
                                    form.setData('tax_name', value)
                                }
                            />
                            <FieldError match className={errorClass}>
                                {form.errors.tax_name}
                            </FieldError>
                        </Field>
                        <Field
                            name="tax_rate"
                            className="min-w-0 space-y-1.5"
                            invalid={Boolean(form.errors.tax_rate)}
                        >
                            <FieldLabel className="block text-sm font-medium">
                                Rate (%)
                            </FieldLabel>
                            <Input
                                className={inputClass}
                                type="number"
                                inputMode="decimal"
                                min={0.01}
                                max={100}
                                step={0.01}
                                autoComplete="off"
                                required={form.data.tax_enabled}
                                disabled={form.processing}
                                value={form.data.tax_rate}
                                onValueChange={(value) =>
                                    form.setData('tax_rate', value)
                                }
                            />
                            <FieldError match className={errorClass}>
                                {form.errors.tax_rate}
                            </FieldError>
                        </Field>
                        <Field
                            name="tax_purpose"
                            className="min-w-0 space-y-1.5 sm:col-span-2"
                            invalid={Boolean(form.errors.tax_purpose)}
                        >
                            <FieldLabel className="block text-sm font-medium">
                                Tax purpose
                            </FieldLabel>
                            <Textarea
                                className={`${inputClass} block resize-y py-2.5`}
                                autoComplete="off"
                                maxLength={240}
                                required={form.data.tax_enabled}
                                disabled={form.processing}
                                rows={2}
                                value={form.data.tax_purpose}
                                onValueChange={(value) =>
                                    form.setData('tax_purpose', value)
                                }
                            />
                            <FieldError match className={errorClass}>
                                {form.errors.tax_purpose}
                            </FieldError>
                        </Field>
                    </div>
                </section>
                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        type="submit"
                        className="cms-primary min-h-11"
                        disabled={form.processing}
                    >
                        {form.processing ? 'Saving…' : 'Save tax settings'}
                    </Button>
                    <p role="status" className="text-sm text-admin-ink">
                        {form.recentlySuccessful && !form.isDirty
                            ? 'Tax settings saved.'
                            : ''}
                    </p>
                </div>
            </form>
        </div>
    );
}
