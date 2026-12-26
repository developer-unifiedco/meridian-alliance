import { Form, Head, Link } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import './meridian-login.css';

export default function ConfirmSignInLink({
    email,
    confirmUrl,
}: {
    email: string;
    confirmUrl: string;
}) {
    return (
        <>
            <Head title="Confirm sign-in" />
            <main id="main" tabIndex={-1} className="meridian-login-page">
                <section
                    className="meridian-login-card meridian-login-confirm"
                    aria-labelledby="login-heading"
                >
                    <div className="meridian-login-content">
                        <header className="meridian-login-header">
                            <h1 id="login-heading">Confirm sign-in</h1>
                            <p>
                                Continue to Meridian Alliance as <strong>{email}</strong>.
                            </p>
                        </header>
                        <Form action={confirmUrl} method="post" options={{ preserveScroll: true }}>
                            {({ processing }) => (
                                <Button
                                    className="meridian-login-submit"
                                    type="submit"
                                    disabled={processing}
                                >
                                    {processing ? 'Signing in…' : 'Sign in'}
                                </Button>
                            )}
                        </Form>
                        <div className="meridian-login-alternatives">
                            <Link href="/login" className="meridian-login-link">
                                Use a different account
                            </Link>
                        </div>
                    </div>
                </section>
            </main>
        </>
    );
}
