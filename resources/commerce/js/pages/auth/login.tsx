import PasswordInput from '@/components/password-input';
import { Checkbox } from '@/components/ui/checkbox';
import { useStorefront } from '@/hooks/use-storefront';
import googleLogo from '@/storefront/google-g.png';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { Input } from '@ui-sdk/react/input';
import { LifeBuoy, PackageCheck, ShoppingBag, Zap } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import './meridian-login.css';

type Props = {
    registrationUrl: string | null;
    resetUrl: string | null;
    googleUrl: string | null;
    googleEnabled: boolean;
    googleError: string | null;
    status: string | null;
    signInLinkStatus: string | null;
    signInLinkError: string | null;
};

const benefits = [
    { icon: PackageCheck, label: 'Track every order' },
    { icon: Zap, label: 'Faster checkout' },
    { icon: LifeBuoy, label: 'Help with any order' },
];

function BagPanel() {
    const { bag, bagCount, shoppingProducts } = useStorefront();

    return (
        <aside className="meridian-login-panel" aria-labelledby="login-panel-heading">
            <div>
                <h2 id="login-panel-heading">
                    {bagCount ? 'Your bag is waiting' : 'Good to see you'}
                </h2>
                {bagCount > 0 && (
                    <p>
                        {bagCount} {bagCount === 1 ? 'item is' : 'items are'} saved
                    </p>
                )}
            </div>

            {bagCount > 0 ? (
                <ul className="meridian-login-thumbnails" aria-label="Products saved in your bag">
                    {bag.slice(0, bag.length > 3 ? 2 : 3).map((line) => {
                        const image =
                            line.offer?.image ||
                            shoppingProducts.find(({ id }) => id === line.id)?.image;
                        return (
                            <li
                                key={`${line.id}:${line.variantId ?? ''}`}
                                className="meridian-login-thumbnail"
                            >
                                {image ? (
                                    <img
                                        src={image}
                                        width={128}
                                        height={128}
                                        alt={line.productName}
                                    />
                                ) : (
                                    <span aria-label={line.productName} role="img">
                                        <ShoppingBag aria-hidden="true" />
                                    </span>
                                )}
                            </li>
                        );
                    })}
                    {bag.length > 3 && (
                        <li className="meridian-login-thumbnail meridian-login-more">
                            <span aria-hidden="true">+{bag.length - 2}</span>
                            <span className="sr-only">{bag.length - 2} more products</span>
                        </li>
                    )}
                </ul>
            ) : (
                <div className="meridian-login-artwork" aria-hidden="true">
                    <img
                        src="/meridian-assets/assets/hero-confectionery-small.webp"
                        alt=""
                        width={720}
                        height={520}
                    />
                </div>
            )}

            <ul className="meridian-login-benefits" aria-label="Benefits of signing in">
                {benefits.map(({ icon: Icon, label }) => (
                    <li key={label}>
                        <Icon aria-hidden="true" /> <span>{label}</span>
                    </li>
                ))}
            </ul>
        </aside>
    );
}

export default function Login({
    registrationUrl,
    resetUrl,
    googleUrl,
    googleEnabled,
    googleError,
    status,
    signInLinkStatus,
    signInLinkError,
}: Props) {
    const password = useForm({ email: '', password: '', remember: false });
    const link = useForm({ email: '' });
    const [linkMode, setLinkMode] = useState(false);
    const [showServerMessage, setShowServerMessage] = useState(true);
    const emailRef = useRef<HTMLInputElement>(null);
    const messageRef = useRef<HTMLParagraphElement>(null);
    const form = linkMode ? link : password;
    const processing = password.processing || link.processing;
    const serverError = showServerMessage ? signInLinkError || googleError : null;
    const emailError = form.errors.email;
    const passwordError = !linkMode ? password.errors.password : null;
    const notice = showServerMessage ? signInLinkStatus || status : null;

    useEffect(() => {
        if (
            window.matchMedia('(min-width: 760px) and (hover: hover) and (pointer: fine)').matches
        ) {
            emailRef.current?.focus({ preventScroll: true });
        }
    }, []);

    useEffect(() => {
        if (emailError) emailRef.current?.focus();
        else if (passwordError) document.getElementById('password')?.focus();
        else if (serverError) messageRef.current?.focus({ preventScroll: true });
    }, [emailError, passwordError, serverError]);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (processing) return;
        setShowServerMessage(true);
        if (linkMode) {
            link.post('/auth/sign-in-link', { preserveScroll: true });
        } else {
            password.post('/login', { preserveScroll: true });
        }
    }

    function switchMethod() {
        if (linkMode) password.setData('email', link.data.email);
        else link.setData('email', password.data.email);

        password.clearErrors();
        link.clearErrors();
        setShowServerMessage(false);
        setLinkMode(!linkMode);
        emailRef.current?.focus({ preventScroll: true });
    }

    return (
        <>
            <Head title="Sign in" />
            <main id="main" tabIndex={-1} className="meridian-login-page">
                <div className="meridian-login-card">
                    <section className="meridian-login-content" aria-labelledby="login-heading">
                        <header className="meridian-login-header">
                            <h1 id="login-heading">
                                {linkMode ? 'Sign in by email' : 'Welcome back'}
                            </h1>
                            <p>
                                {linkMode
                                    ? 'Enter your email address and we’ll send you a one-time link.'
                                    : 'Sign in to check out and track your orders.'}
                            </p>
                        </header>

                        {!linkMode && googleEnabled && (
                            <div className="meridian-login-google-section">
                                {googleUrl ? (
                                    <a href={googleUrl} className="meridian-login-google">
                                        <img src={googleLogo} width={18} height={18} alt="" />
                                        Continue with Google
                                    </a>
                                ) : (
                                    <>
                                        <Button
                                            type="button"
                                            className="meridian-login-google"
                                            disabled
                                            aria-describedby="login-google-status"
                                        >
                                            <img src={googleLogo} width={18} height={18} alt="" />
                                            Continue with Google
                                        </Button>
                                        <p
                                            id="login-google-status"
                                            className="meridian-login-google-status"
                                        >
                                            Google sign-in is currently unavailable.
                                        </p>
                                    </>
                                )}
                                <p className="meridian-login-divider">or use email</p>
                            </div>
                        )}

                        <form
                            className="meridian-login-form"
                            noValidate
                            onSubmit={submit}
                            aria-busy={processing}
                        >
                            {serverError ? (
                                <p
                                    id="login-message"
                                    ref={messageRef}
                                    tabIndex={-1}
                                    role="alert"
                                    className="meridian-login-message meridian-login-error"
                                >
                                    {serverError}
                                </p>
                            ) : (
                                notice && (
                                    <p role="status" className="meridian-login-message">
                                        {notice}
                                    </p>
                                )
                            )}
                            <div className="meridian-login-field">
                                <label htmlFor="email">Email address</label>
                                <Input
                                    ref={emailRef}
                                    id="email"
                                    name="email"
                                    type="email"
                                    autoComplete={linkMode ? 'email' : 'username'}
                                    inputMode="email"
                                    spellCheck={false}
                                    required
                                    className="meridian-login-input"
                                    value={form.data.email}
                                    aria-invalid={Boolean(form.errors.email)}
                                    aria-describedby={emailError ? 'login-email-error' : undefined}
                                    onChange={(event) => {
                                        if (linkMode) {
                                            link.setData('email', event.target.value);
                                            link.clearErrors('email');
                                        } else {
                                            password.setData('email', event.target.value);
                                            password.clearErrors('email');
                                        }
                                    }}
                                />
                                {emailError && <p id="login-email-error" className="meridian-form-error">{emailError}</p>}
                            </div>
                            {!linkMode && (
                                <>
                                    <div className="meridian-login-field">
                                        <div className="meridian-login-label-row">
                                            <label htmlFor="password">Password</label>
                                            {resetUrl && (
                                                <Link
                                                    href={resetUrl}
                                                    className="meridian-login-link"
                                                >
                                                    Forgot password?
                                                </Link>
                                            )}
                                        </div>
                                        <PasswordInput
                                            id="password"
                                            name="password"
                                            autoComplete="current-password"
                                            className="meridian-login-input"
                                            required
                                            value={password.data.password}
                                            aria-invalid={Boolean(password.errors.password)}
                                            aria-describedby={
                                                password.errors.password
                                                    ? 'login-password-error'
                                                    : undefined
                                            }
                                            onChange={(event) => {
                                                password.setData('password', event.target.value);
                                                password.clearErrors('password', 'email');
                                            }}
                                        />
                                        {passwordError && <p id="login-password-error" className="meridian-form-error">{passwordError}</p>}
                                    </div>
                                    <label className="meridian-login-remember">
                                        <Checkbox
                                            name="remember"
                                            checked={password.data.remember}
                                            onCheckedChange={(checked) =>
                                                password.setData('remember', checked === true)
                                            }
                                        />
                                        <span>Keep me signed in on this device</span>
                                    </label>
                                </>
                            )}
                            <Button
                                type="submit"
                                className="meridian-login-submit"
                                disabled={processing}
                            >
                                {linkMode
                                    ? processing
                                        ? 'Sending link…'
                                        : 'Email me a sign-in link'
                                    : processing
                                      ? 'Signing in…'
                                      : 'Sign in'}
                            </Button>
                        </form>

                        <div className="meridian-login-alternatives">
                            <Button
                                type="button"
                                className="meridian-login-link"
                                disabled={processing}
                                onClick={switchMethod}
                            >
                                {linkMode
                                    ? 'Use my password instead'
                                    : 'Email me a sign-in link instead'}
                            </Button>
                            {registrationUrl && (
                                <p>
                                    New here?{' '}
                                    <Link href={registrationUrl} className="meridian-login-link">
                                        Create an account
                                    </Link>
                                </p>
                            )}
                        </div>
                    </section>
                    <BagPanel />
                </div>
            </main>
        </>
    );
}
