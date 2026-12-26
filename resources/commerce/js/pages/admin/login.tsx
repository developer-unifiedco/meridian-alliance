import { Head, Link, useForm } from '@inertiajs/react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { AdminBrand } from '@/components/admin/admin-brand';
import AuthThemeShell from '@/layouts/auth/auth-theme-shell';

export default function AdminLogin({ status }: { status?: string }) {
    const [showPassword, setShowPassword] = useState(false);
    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        post('/admin/login');
    };

    return (
        <>
            <Head title="Staff Sign In" />

            <AuthThemeShell>
                <div className="mb-6">
                    <AdminBrand />
                    <h1 className="mt-5 text-xl font-semibold tracking-tight text-admin-ink">
                        Staff sign in
                    </h1>
                </div>

                {status && <p role="status" className="mb-4 text-sm text-admin-ink">{status}</p>}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label
                            htmlFor="admin-email"
                            className="mb-1.5 block text-xs font-medium text-admin-muted"
                        >
                            Email address
                        </label>
                        <input
                            id="admin-email"
                            type="email"
                            name="email"
                            required
                            autoComplete="email"
                            spellCheck={false}
                            aria-invalid={!!errors.email}
                            aria-describedby={
                                errors.email ? 'admin-email-error' : undefined
                            }
                            value={data.email}
                            onChange={(e) => setData('email', e.target.value)}
                            className="admin-glass-input h-11 w-full rounded-xl px-3.5 text-sm"
                        />
                        {errors.email && (
                            <p
                                id="admin-email-error"
                                role="alert"
                                className="mt-1.5 text-xs text-admin-danger"
                            >
                                {errors.email}
                            </p>
                        )}
                    </div>

                    <div>
                        <label
                            htmlFor="admin-password"
                            className="mb-1.5 block text-xs font-medium text-admin-muted"
                        >
                            Password
                        </label>
                        <div className="relative">
                            <input
                                id="admin-password"
                                type={showPassword ? 'text' : 'password'}
                                name="password"
                                required
                                autoComplete="current-password"
                                aria-invalid={!!errors.password}
                                aria-describedby={
                                    errors.password
                                        ? 'admin-password-error'
                                        : undefined
                                }
                                value={data.password}
                                onChange={(e) =>
                                    setData('password', e.target.value)
                                }
                                className="admin-glass-input h-11 w-full rounded-xl pr-10 pl-3.5 text-sm"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={
                                    showPassword
                                        ? 'Hide password'
                                        : 'Show password'
                                }
                                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-admin-subtle hover:text-admin-ink"
                            >
                                {showPassword ? (
                                    <EyeOff
                                        aria-hidden="true"
                                        className="size-4"
                                    />
                                ) : (
                                    <Eye
                                        aria-hidden="true"
                                        className="size-4"
                                    />
                                )}
                            </button>
                        </div>
                        {errors.password && (
                            <p
                                id="admin-password-error"
                                role="alert"
                                className="mt-1.5 text-xs text-admin-danger"
                            >
                                {errors.password}
                            </p>
                        )}
                    </div>

                    <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs text-admin-muted select-none">
                        <input
                            type="checkbox"
                            name="remember"
                            checked={data.remember}
                            onChange={(e) =>
                                setData('remember', e.target.checked)
                            }
                            className="size-4 rounded border-admin-control bg-admin-ink/10 accent-admin-accent"
                        />
                        Keep me signed in on this device
                    </label>

                    <button
                        type="submit"
                        disabled={processing}
                        aria-busy={processing}
                        className="admin-btn-primary mt-2 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-admin-accent px-4 text-sm font-medium text-admin-on-accent motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)] enabled:hover:brightness-95 motion-safe:enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-65"
                    >
                        {processing && (
                            <LoaderCircle
                                aria-hidden="true"
                                className="size-4 motion-safe:animate-spin"
                            />
                        )}
                        {processing ? 'Signing in…' : 'Sign in'}
                    </button>
                </form>

                <div className="mt-6 flex flex-wrap justify-between gap-x-4 border-t border-admin-line pt-2 text-sm">
                    <Link
                        href="/admin/forgot-password"
                        className="inline-flex min-h-11 items-center text-admin-ink underline underline-offset-4"
                    >
                        Forgot password?
                    </Link>
                    <a
                        href="/"
                        className="inline-flex min-h-11 items-center text-admin-muted underline-offset-4 hover:text-admin-ink hover:underline"
                    >
                        Back to storefront
                    </a>
                </div>
            </AuthThemeShell>
        </>
    );
}
