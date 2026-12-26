import { Form, Head } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import {
    PasswordInput,
    PasswordInputControl,
    PasswordInputToggle,
} from '@ui-sdk/react/password-input';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { GoogleAccountEntry } from '@/components/storefront/google-account-entry';
import TextLink from '@/components/text-link';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useStorefront } from '@/hooks/use-storefront';
import { login } from '@/routes';
import { store } from '@/routes/register';
import './meridian-login.css';
import './meridian-register.css';

type Props = {
    passwordRules: string;
    registeredEmailMessage: string;
    googleUrl: string | null;
    googleEnabled: boolean;
    googleError?: string | null;
};

export default function Register({
    passwordRules,
    registeredEmailMessage,
    googleUrl,
    googleEnabled,
    googleError,
}: Props) {
    const { openInfo } = useStorefront();
    const [password, setPassword] = useState('');
    const passwordMinimum = Number(passwordRules.match(/minlength:\s*(\d+)/i)?.[1] ?? 8);
    const meetsMinimum = [...password].length >= passwordMinimum;

    return (
        <>
            <Head title="Create your account" />
            <main id="main" tabIndex={-1} className="meridian-login-page meridian-register-page">
                <div className="meridian-login-card">
                    <section className="meridian-login-content" aria-labelledby="register-heading">
                        <header className="meridian-login-header">
                            <h1 id="register-heading">Create your account</h1>
                            <p>Track orders and check out faster.</p>
                        </header>

                        <GoogleAccountEntry
                            href={googleUrl}
                            enabled={googleEnabled}
                            error={googleError}
                        />

                        <Form
                            action={store.url()}
                            method="post"
                            resetOnSuccess={['password']}
                            className="meridian-login-form"
                            onError={(errors) => {
                                const field = ['name', 'email', 'password'].find(
                                    (name) => errors[name],
                                );
                                if (field) {
                                    requestAnimationFrame(() =>
                                        document.getElementById(`register-${field}`)?.focus(),
                                    );
                                }
                            }}
                        >
                            {({ processing, errors, clearErrors }) => (
                                <>
                                    <div className="meridian-login-field">
                                        <Label htmlFor="register-name">Full name</Label>
                                        <Input
                                            id="register-name"
                                            name="name"
                                            className="meridian-login-input"
                                            autoComplete="name"
                                            required
                                            maxLength={255}
                                            aria-invalid={!!errors.name}
                                            aria-describedby={
                                                errors.name ? 'register-name-error' : undefined
                                            }
                                        />
                                        <InputError
                                            id="register-name-error"
                                            message={errors.name}
                                        />
                                    </div>
                                    <div className="meridian-login-field">
                                        <Label htmlFor="register-email">Email address</Label>
                                        <Input
                                            id="register-email"
                                            name="email"
                                            type="email"
                                            className="meridian-login-input"
                                            autoComplete="email"
                                            spellCheck={false}
                                            required
                                            maxLength={255}
                                            aria-invalid={!!errors.email}
                                            aria-describedby={
                                                errors.email ? 'register-email-error' : undefined
                                            }
                                            onChange={() => clearErrors('email')}
                                        />
                                        {errors.email && (
                                            <p
                                                id="register-email-error"
                                                className="meridian-signup-error"
                                            >
                                                {errors.email}
                                                {errors.email === registeredEmailMessage && (
                                                    <>
                                                        {' '}
                                                        <TextLink
                                                            className="meridian-login-link"
                                                            href={login()}
                                                        >
                                                            Sign in
                                                        </TextLink>
                                                    </>
                                                )}
                                            </p>
                                        )}
                                    </div>
                                    <div className="meridian-login-field">
                                        <Label htmlFor="register-password">Password</Label>
                                        <PasswordInput
                                            name="password"
                                            className="meridian-signup-password"
                                            autoComplete="new-password"
                                            required
                                            onValueChange={setPassword}
                                        >
                                            <PasswordInputControl
                                                id="register-password"
                                                className="meridian-login-input"
                                                minLength={passwordMinimum}
                                                passwordrules={passwordRules}
                                                aria-invalid={!!errors.password}
                                                aria-describedby={
                                                    errors.password
                                                        ? 'register-password-hint register-password-error'
                                                        : 'register-password-hint'
                                                }
                                            />
                                            <PasswordInputToggle
                                                className="meridian-signup-password-toggle"
                                                aria-label="Show password"
                                            >
                                                {({ visible }) =>
                                                    visible ? (
                                                        <EyeOff aria-hidden="true" />
                                                    ) : (
                                                        <Eye aria-hidden="true" />
                                                    )
                                                }
                                            </PasswordInputToggle>
                                        </PasswordInput>
                                        <p
                                            id="register-password-hint"
                                            className="meridian-signup-password-hint"
                                            data-met={meetsMinimum}
                                            aria-live="polite"
                                        >
                                            {meetsMinimum && (
                                                <>
                                                    <Check aria-hidden="true" />
                                                    <span className="sr-only">
                                                        Requirement met.{' '}
                                                    </span>
                                                </>
                                            )}
                                            At least {passwordMinimum} characters
                                        </p>
                                        <InputError
                                            id="register-password-error"
                                            message={errors.password}
                                        />
                                    </div>
                                    <Button
                                        type="submit"
                                        className="meridian-login-submit"
                                        disabled={processing}
                                        aria-busy={processing}
                                        data-test="register-user-button"
                                    >
                                        {processing && <Spinner aria-hidden="true" />}
                                        {processing ? 'Creating account…' : 'Create account'}
                                    </Button>
                                </>
                            )}
                        </Form>

                        <p className="meridian-signup-terms">
                            By continuing you agree to the{' '}
                            <Button
                                type="button"
                                className="meridian-login-link"
                                aria-haspopup="dialog"
                                onClick={() => openInfo('policies')}
                            >
                                Terms
                            </Button>{' '}
                            and{' '}
                            <Button
                                type="button"
                                className="meridian-login-link"
                                aria-haspopup="dialog"
                                onClick={() => openInfo('privacy')}
                            >
                                Privacy Policy
                            </Button>
                        </p>
                        <p className="meridian-signup-switch">
                            Already have an account?{' '}
                            <TextLink className="meridian-login-link" href={login()}>
                                Sign in
                            </TextLink>
                        </p>
                    </section>
                    <div
                        className="meridian-login-panel meridian-register-panel"
                        aria-hidden="true"
                    >
                        <div className="meridian-login-artwork">
                            <img
                                src="/meridian-assets/assets/hero-confectionery-small.webp"
                                alt=""
                                width={720}
                                height={520}
                            />
                        </div>
                    </div>
                </div>
            </main>
        </>
    );
}
