import '../../css/checkout.css';
import { Head } from '@inertiajs/react';
import { BagContents } from '@/components/storefront/bag-contents';

export default function CheckoutBag() {
    return (
        <main id="main" tabIndex={-1} className="meridian-bag-page meridian-commerce-wrap">
            <Head title="Shopping bag" />
            <header className="checkout-heading">
                <h1 data-storefront-translate="">Shopping bag</h1>
            </header>
            <BagContents page />
        </main>
    );
}
