import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, useState } from 'react';
import {
    analyticsChoice,
    saveAnalyticsChoice,
    trackActivity,
    trackCart,
    watchPrivacy,
    type AnalyticsChoice,
} from '../../storefront/activity';
import './cookie-preferences.css';

export function CookiePreferences({
    path,
    market,
    product,
}: {
    path: string;
    market?: string;
    product?: string;
}) {
    const [choice, setChoice] = useState<AnalyticsChoice | null>('decline');
    const [open, setOpen] = useState(false);
    const [failed, setFailed] = useState(false);
    const heading = useRef<HTMLHeadingElement>(null);
    const previousFocus = useRef<HTMLElement | null>(null);
    const lastTracked = useRef('');

    useEffect(() => {
        const sync = () => setChoice(analyticsChoice());
        sync();
        return watchPrivacy(() => {
            previousFocus.current =
                document.activeElement instanceof HTMLElement ? document.activeElement : null;
            setOpen(true);
            requestAnimationFrame(() => heading.current?.focus());
        }, sync);
    }, []);

    useEffect(() => {
        if (choice !== 'allow') {
            lastTracked.current = '';
            return;
        }
        const key = JSON.stringify([path, market, product]);
        if (lastTracked.current === key) return;
        lastTracked.current = key;
        trackActivity({ event: 'visit' });
        if (product) trackActivity({ event: 'view', product });
        const query = new URLSearchParams(window.location.search).get('q')?.trim().slice(0, 120);
        if (query) trackActivity({ event: 'search', query });
    }, [path, market, product, choice]);

    useEffect(() => {
        if (choice === 'allow') trackCart();
    }, [choice]);

    if (!open && choice !== null) return null;

    function select(value: AnalyticsChoice) {
        if (!saveAnalyticsChoice(value)) {
            setFailed(true);
            return;
        }
        setOpen(false);
        setFailed(false);
        previousFocus.current?.focus();
    }

    return (
        <section className="meridian-cookie-panel" aria-labelledby="cookie-preferences-title">
            <div>
                <h2 id="cookie-preferences-title" ref={heading} tabIndex={-1}>
                    Cookie preferences
                </h2>
                <p>
                    Essential cookies keep sign-in and checkout working. With your permission,
                    anonymous analytics help us understand browsing and shopping activity.
                </p>
                {failed && (
                    <p role="alert">
                        Your browser couldn’t save the preference. Analytics stays off unless you
                        allow it.
                    </p>
                )}
            </div>
            <div className="meridian-cookie-actions">
                <Button className="meridian-cookie-decline" onClick={() => select('decline')}>
                    Essential only
                </Button>
                <Button className="meridian-cookie-allow" onClick={() => select('allow')}>
                    Allow analytics
                </Button>
            </div>
        </section>
    );
}
