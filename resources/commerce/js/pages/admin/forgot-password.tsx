import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import {
    AdminAccountField,
    adminAccountError,
    adminAccountInput,
    useAdminAccountErrorFocus,
} from '@/components/admin/admin-account-field';
import { AdminBrand } from '@/components/admin/admin-brand';
import AuthThemeShell from '@/layouts/auth/auth-theme-shell';

export default function AdminForgotPassword({ status }: { status: string | null }) {
    const form = useForm({ email: '' });
    const element = useAdminAccountErrorFocus(form.errors);

    return (
        <AuthThemeShell>
            <Head title="Forgot password" />
            <AdminBrand />
            <h1 className="mt-5 text-xl font-semibold tracking-tight text-admin-ink">Reset your admin password</h1>
            <p className="mt-2 text-sm text-admin-muted">Enter your staff email address to request a reset link.</p>
            <p role="status" className="mt-4 text-sm text-admin-ink empty:sr-only">{status}</p>
            <form
                ref={element}
                className="mt-5 grid gap-4"
                aria-busy={form.processing}
                onSubmit={(event) => {
                    event.preventDefault();
                    form.post('/admin/forgot-password');
                }}
            >
                <AdminAccountField id="admin-recovery-email" label="Staff email address" error={form.errors.email}>
                    <input
                        id="admin-recovery-email" name="email" type="email" required maxLength={255}
                        autoComplete="username" spellCheck={false} className={adminAccountInput}
                        value={form.data.email} onChange={(event) => form.setData('email', event.target.value)}
                        {...adminAccountError('admin-recovery-email', form.errors.email)}
                    />
                </AdminAccountField>
                <Button type="submit" disabled={form.processing} className="cms-primary min-h-11!">
                    {form.processing ? 'Sending…' : 'Send reset link'}
                </Button>
            </form>
            <Link href="/admin/login" className="mt-2 inline-flex min-h-11 items-center text-sm text-admin-ink underline underline-offset-4">Back to staff sign in</Link>
        </AuthThemeShell>
    );
}
