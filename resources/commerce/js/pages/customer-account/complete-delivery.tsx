import { Head } from '@inertiajs/react';
import { UserRound } from 'lucide-react';
import {
    CustomerDeliveryForm,
    type CustomerDeliveryDetails,
} from '@/components/storefront/customer-delivery-form';
import '../auth/meridian-auth.css';

export default function CompleteDelivery({
    customer,
    ...details
}: CustomerDeliveryDetails & { customer: { name: string; email: string } }) {
    return (
        <main id="main" tabIndex={-1} className="meridian-onboarding">
            <Head title="Contact and delivery details" />
            <section
                className="meridian-onboarding-panel"
                aria-labelledby="delivery-onboarding-title"
            >
                <header>
                    <h1 id="delivery-onboarding-title">Complete your delivery details</h1>
                    <p>Add your mobile number and address so they’re ready when you check out.</p>
                </header>
                <div className="meridian-onboarding-account">
                    <UserRound aria-hidden="true" />
                    <div>
                        <strong>{customer.name}</strong>
                        <span>{customer.email}</span>
                    </div>
                </div>
                <CustomerDeliveryForm
                    {...details}
                    action="/my-profile/complete-delivery"
                    method="put"
                    submitLabel="Save and continue"
                />
            </section>
        </main>
    );
}
