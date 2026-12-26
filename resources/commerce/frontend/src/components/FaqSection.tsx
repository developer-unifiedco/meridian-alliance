export function FaqSection() {
    return (
        <section className="faq page-width" id="faq" aria-labelledby="faq-heading">
            <div className="section-heading">
                <h2 id="faq-heading">FAQ</h2>
                <a className="text-link" href="mailto:meridianallianceuae@gmail.com">
                    Ask our team
                </a>
            </div>
            <div className="faq-items">
                <details>
                    <summary>
                        How do I request a wholesale quote?
                        <svg className="icon" aria-hidden="true">
                            <use href="#icon-down"></use>
                        </svg>
                    </summary>
                    <p>
                        Choose carton quantities in the{' '}
                        <a className="text-link" href="/wholesale">
                            wholesale catalogue
                        </a>{' '}
                        and send your company, destination and email address. We’ll email your
                        quotation.
                    </p>
                </details>
                <details>
                    <summary>
                        Can I enquire about a mixed assortment?
                        <svg className="icon" aria-hidden="true">
                            <use href="#icon-down"></use>
                        </svg>
                    </summary>
                    <p>
                        Yes. Add the items you are interested in to one quote request and our team
                        can confirm the available packs.
                    </p>
                </details>
                <details>
                    <summary>
                        Where can I find carton sizes?
                        <svg className="icon" aria-hidden="true">
                            <use href="#icon-down"></use>
                        </svg>
                    </summary>
                    <p>
                        Check the pack format and net weight on each product card, or download the
                        wholesale catalogue.
                    </p>
                </details>
                <details>
                    <summary>
                        Do you handle export enquiries?
                        <svg className="icon" aria-hidden="true">
                            <use href="#icon-down"></use>
                        </svg>
                    </summary>
                    <p>
                        Yes. Share the destination with your enquiry so our team can confirm
                        shipment options.
                    </p>
                </details>
                <details>
                    <summary>
                        How do I confirm stock and expiry?
                        <svg className="icon" aria-hidden="true">
                            <use href="#icon-down"></use>
                        </svg>
                    </summary>
                    <p>
                        Share the item code and quantity you need. Our team will confirm stock,
                        current pack artwork and expiry.
                    </p>
                </details>
            </div>
        </section>
    );
}
