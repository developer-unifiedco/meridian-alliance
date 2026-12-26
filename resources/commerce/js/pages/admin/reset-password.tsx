import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import {
    AdminAccountField,
    adminAccountError,
    adminAccountInput,
    useAdminAccountErrorFocus,
} from '@/components/admin/admin-account-field';
import { AdminBrand } from '@/components/admin/admin-brand';
import PasswordInput from '@/components/password-input';
import AuthThemeShell from '@/layouts/auth/auth-theme-shell';

export default function AdminResetPassword({ email, token }: { email: string; token: string }) {
    const form = useForm({ email, token, password: '', password_confirmation: '' });
    const element = useAdminAccountErrorFocus(form.errors);

    return (
        <AuthThemeShell>
            <Head title="Set a new password" />
            <AdminBrand />
            <h1 className="mt-5 text-xl font-semibold tracking-tight text-admin-ink">Set a new admin password</h1>
            <form
                ref={element}
                className="mt-5 grid gap-4"
                aria-busy={form.processing}
                onSubmit={(event) => {
                    event.preventDefault();
                    form.post('/admin/reset-password');
                }}
            >
                <AdminAccountField id="admin-reset-email" label="Staff email address" error={form.errors.email}>
                    <input
                        id="admin-reset-email" name="email" type="email" required maxLength={255}
                        autoComplete="username" spellCheck={false} className={adminAccountInput}
                        value={form.data.email} onChange={(event) => form.setData('email', event.target.value)}
                        {...adminAccountError('admin-reset-email', form.errors.email)}
                    />
                </AdminAccountField>
                {([
                    ['password', 'New password'],
                    ['password_confirmation', 'Confirm new password'],
                ] as const).map(([name, label]) => (
                    <AdminAccountField key={name} id={`admin-reset-${name}`} label={label} error={form.errors[name]}>
                        <PasswordInput
                            id={`admin-reset-${name}`} name={name} autoComplete="new-password" required
                            className={`${adminAccountInput} pr-11`} value={form.data[name]}
                            onChange={(event) => form.setData(name, event.target.value)}
                            {...adminAccountError(`admin-reset-${name}`, form.errors[name])}
                        />
                    </AdminAccountField>
                ))}
                {form.errors.token && <p role="alert" className="text-sm text-admin-danger">{form.errors.token}</p>}
                <Button type="submit" disabled={form.processing} className="cms-primary min-h-11!">
                    {form.processing ? 'Resetting…' : 'Reset password'}
                </Button>
            </form>
            <Link href="/admin/forgot-password" className="mt-2 inline-flex min-h-11 items-center text-sm text-admin-ink underline underline-offset-4">Request a new reset link</Link>
        </AuthThemeShell>
    );
}
