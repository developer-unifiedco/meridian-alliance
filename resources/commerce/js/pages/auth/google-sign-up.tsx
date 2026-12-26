import { Head } from '@inertiajs/react';
import { Check, UserRound } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
    CustomerDeliveryForm,
    type CustomerDeliveryDetails,
} from '@/components/storefront/customer-delivery-form';
import './meridian-auth.css';
import './meridian-login.css';
import './meridian-register.css';

type Props = CustomerDeliveryDetails & {
    customer: { name: string; email: string };
    googleSignup: {
        attempt: string;
        saveUrl: string;
        restartUrl: string;
        newCustomer: boolean;
        checkoutCountry: { code: string; name: string } | null;
    };
};

export default function GoogleSignUp({ customer, googleSignup, ...details }: Props) {
    const heading = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        heading.current?.focus({ preventScroll: true });
    }, [googleSignup.attempt]);

    return (
        <>
            <Head title="Finish signing up with Google" />
            <main id="main" tabIndex={-1} className="meridian-login-page meridian-google-sign-up">
                <section
                    className="meridian-login-card meridian-google-sign-up-card"
                    aria-labelledby="google-sign-up-title"
                >
                    <div className="meridian-login-content">
                        <ol
                            className="meridian-google-sign-up-progress"
                            aria-label="Google sign-up progress"
                        >
                            <li>
                                <span className="meridian-google-sign-up-marker" aria-hidden="true">
                                    <Check />
                                </span>
                                <span>
                                    Google account<span className="sr-only"> verified</span>
                                </span>
                            </li>
                            <li aria-current="step">
                                <span className="meridian-google-sign-up-marker" aria-hidden="true">
                                    2
                                </span>
                                <span>
                                    Delivery details<span className="sr-only">, step 2 of 2</span>
                                </span>
                            </li>
                        </ol>
                        <header className="meridian-login-header">
                            <h1 id="google-sign-up-title" ref={heading} tabIndex={-1}>
                                Add your delivery details
                            </h1>
                            <p>Save your mobile number and address so they’re ready at checkout.</p>
                        </header>
                        <div className="meridian-onboarding-account">
                            <UserRound aria-hidden="true" />
                            <div>
                                <strong>{customer.name}</strong>
                                <span>{customer.email}</span>
                            </div>
                        </div>
                        <CustomerDeliveryForm
                            key={googleSignup.attempt}
                            {...details}
                            action={googleSignup.saveUrl}
                            method="post"
                            attempt={googleSignup.attempt}
                            checkoutCountry={googleSignup.checkoutCountry}
                            submitLabel={
                                googleSignup.newCustomer ? 'Finish sign-up' : 'Save and continue'
                            }
                        />
                        <a
                            className="meridian-login-link meridian-google-sign-up-restart"
                            href={googleSignup.restartUrl}
                        >
                            Restart Google sign-up
                        </a>
                    </div>
                </section>
            </main>
        </>
    );
}
