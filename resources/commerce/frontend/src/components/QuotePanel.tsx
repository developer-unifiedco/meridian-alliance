import {
    Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem,
    ComboboxList, ComboboxTrigger,
} from '@ui-sdk/react/combobox';
import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cartonCount, clearSubmittedQuote, removeUnavailableCartons, useQuote } from '../quote';
import { loadWholesale, useWholesale } from '../wholesale';
import { CartonQuantity } from './CartonQuantity';

function requestKey() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const value = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    return [value.slice(0, 8), value.slice(8, 12), value.slice(12, 16), value.slice(16, 20), value.slice(20)].join('-');
}

export function QuotePanel() {
    const quantities = useQuote();
    const { catalogue, error: loadError } = useWholesale();
    const available = catalogue?.groups.flatMap((group) => group.products) ?? [];
    const lines = available.filter((product) => quantities.has(product.sku));
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const [sent, setSent] = useState<{ email: string; reference: string } | null>(null);
    const feedback = useRef<HTMLDivElement>(null);
    const previousRequest = useRef<{ body: string; key: string } | null>(null);
    const total = cartonCount();
    const hasUnavailableItems = Boolean(catalogue && lines.length !== quantities.size);

    useEffect(() => {
        setError('');
    }, [quantities]);
    useEffect(() => {
        if (error || sent) feedback.current?.focus();
    }, [error, sent]);

    async function request(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!lines.length || sending || hasUnavailableItems) return;

        const form = new FormData(event.currentTarget);
        const email = String(form.get('email') ?? '').trim();
        const items = lines.map((product) => ({
            sku: product.sku, cartons: quantities.get(product.sku), pack: product.pack,
        }));
        const details = {
            email, company: String(form.get('company') ?? '').trim(),
            destination: String(form.get('destination') ?? '').trim(),
            country_code: String(form.get('country_code') ?? ''),
            items,
        };
        const body = JSON.stringify(details);
        setSending(true);
        setError('');

        try {
            if (previousRequest.current?.body !== body) {
                previousRequest.current = { body, key: requestKey() };
            }
            const csrf = document.cookie.split('; ').find((cookie) => cookie.startsWith('XSRF-TOKEN='))
                ?.slice('XSRF-TOKEN='.length);
            const response = await fetch('/wholesale/quote', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': decodeURIComponent(csrf ?? ''),
                },
                body: JSON.stringify({ ...details, request_key: previousRequest.current.key }),
            });
            if (response.status === 419) {
                setError('Your session expired. Refresh the page and try again.');
                return;
            }
            const result = await response.json();
            if (response.status === 422) {
                if (Object.keys(result.errors ?? {}).some((field) => field.startsWith('items.'))) {
                    await loadWholesale();
                }
                setError(result.message || 'Check the request details and try again.');
                return;
            }
            if (response.status === 429) {
                setError('Too many requests. Wait a moment and try again.');
                return;
            }
            if (!response.ok || !result.accepted) throw new Error('Request unavailable');

            previousRequest.current = null;
            setSent({ email, reference: result.reference });
            clearSubmittedQuote(quantities);
        } catch {
            setError('We couldn’t confirm your request. Your cartons are still selected. Try again.');
        } finally {
            setSending(false);
        }
    }

    return (
        <dialog
            id="quote-panel"
            data-storefront-translate=""
            className="sheet quote-sheet"
            aria-labelledby="quote-heading"
            onClose={() => {
                setSent(null);
                setError('');
            }}
        >
            <div className="sheet-content">
                <div className="sheet-heading">
                    <h2 id="quote-heading">Your quote list</h2>
                    <Button className="icon-button" data-close="" aria-label="Close quote list">
                        <svg className="icon" aria-hidden="true"><use href="#icon-close" /></svg>
                    </Button>
                </div>
                {sent ? (
                    <div role="status" className="quote-result" ref={feedback} tabIndex={-1}>
                        <strong>Request received</strong>
                        <p>Our wholesale team will email your quotation to {sent.email}.</p>
                        <p className="quote-reference">Reference {sent.reference}</p>
                        <Button className="button button-navy" data-close="">Continue browsing</Button>
                    </div>
                ) : !total ? (
                    <div id="quote-empty" className="quote-result">
                        <p>Choose carton quantities in the wholesale catalogue to request a quotation.</p>
                        <a href="/wholesale#wholesale" className="button button-navy" data-close="">Choose cartons</a>
                    </div>
                ) : !catalogue ? (
                    <div className="quote-result">
                        <p role="status">{loadError ? 'We couldn’t load the wholesale catalogue.' : 'Checking your carton selection…'}</p>
                        {loadError && <Button className="button button-navy" onClick={() => { void loadWholesale(); }}>Try again</Button>}
                    </div>
                ) : (
                    <form className="trade-form" onSubmit={request} onChange={() => setError('')}>
                        <p role="status">
                            {total} {total === 1 ? 'carton' : 'cartons'} · {quantities.size}{' '}
                            {quantities.size === 1 ? 'SKU' : 'SKUs'}
                        </p>
                        {hasUnavailableItems && (
                            <div className="quote-notice">
                                <p>Some selected SKUs are no longer available for wholesale.</p>
                                <Button className="text-link" onClick={() => removeUnavailableCartons(new Set(lines.map((line) => line.sku)))}>
                                    Remove unavailable SKUs
                                </Button>
                            </div>
                        )}
                        <ul id="quote-list">
                            {lines.map((product) => (
                                <li key={product.sku} className="quote-item">
                                    {product.image ? <img src={product.image} alt="" width="76" height="56" loading="lazy" /> : <span className="trade-product-placeholder" aria-hidden="true" />}
                                    <div>
                                        <strong>{product.name}</strong>
                                        <small>{product.sku} · {product.pack} per carton</small>
                                        <CartonQuantity product={product} count={quantities.get(product.sku) ?? 0} disabled={sending} />
                                    </div>
                                </li>
                            ))}
                        </ul>
                        <label>
                            Company
                            <input name="company" autoComplete="organization" required maxLength={120} />
                        </label>
                        <Field name="country_code" className="quote-country">
                            <FieldLabel>Delivery country</FieldLabel>
                            <Combobox required autoHighlight itemToLabel={(code: string) => catalogue.countries.find((country) => country.value === code)?.label ?? code}>
                                <div className="quote-country-control">
                                    <ComboboxInput placeholder="Search countries…" autoComplete="off" spellCheck={false} />
                                    <ComboboxTrigger aria-label="Show delivery countries">
                                        <svg className="icon" aria-hidden="true"><use href="#icon-down" /></svg>
                                    </ComboboxTrigger>
                                </div>
                                <ComboboxContent className="trade-options quote-country-options">
                                    <ComboboxEmpty className="quote-country-empty">No matching countries.</ComboboxEmpty>
                                    <ComboboxList>
                                        {catalogue.countries.map((country) => (
                                            <ComboboxItem key={country.value} value={country.value} label={country.label}>
                                                {country.label}
                                            </ComboboxItem>
                                        ))}
                                    </ComboboxList>
                                </ComboboxContent>
                            </Combobox>
                            <FieldError match="valueMissing">Choose a delivery country.</FieldError>
                        </Field>
                        <label>
                            Delivery city or area (optional)
                            <input name="destination" autoComplete="address-level2" maxLength={160} />
                        </label>
                        <label>
                            Email for your quotation
                            <input name="email" type="email" autoComplete="email" required maxLength={254} />
                        </label>
                        {error && <div ref={feedback} tabIndex={-1}><p role="alert">{error}</p></div>}
                        <Button type="submit" className="button button-navy" disabled={sending || hasUnavailableItems}
                            data-agent-confirm="Sends the carton selection and contact details to Meridian Alliance">
                            {sending ? 'Sending…' : 'Send quote request'}
                        </Button>
                    </form>
                )}
            </div>
        </dialog>
    );
}
