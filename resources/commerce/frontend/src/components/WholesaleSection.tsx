export function WholesaleSection() {
    return (
        <section id="wholesale-story" aria-labelledby="wholesale-heading" tabIndex={-1}>
            <div id="assortment" hidden></div>
            <div id="wholesale-details" className="feature">
                <img
                    src="/meridian-assets/assets/catalogue/story.webp"
                    width="837"
                    height="1050"
                    alt="Boxed chocolates with chocolate pieces alongside"
                    loading="lazy"
                    decoding="async"
                />
                <div className="feature-copy">
                    <h2 id="wholesale-heading">Sweets for your shelves</h2>
                    <p>
                        Build an assortment of milk candies, jellies, pralines and snack bars. Ask
                        our team about carton sizes, availability and a quote for your business.
                    </p>
                    <a className="button button-gold" href="/wholesale">
                        Browse wholesale catalogue
                    </a>
                    <div className="feature-formats" aria-label="In the catalogue">
                        <a href="#milk-candies">
                            <img
                                src="/meridian-assets/assets/catalogue/M048.webp"
                                width="180"
                                height="180"
                                alt=""
                            />
                            Milk candies
                        </a>
                        <a href="#fruit-jellies">
                            <img
                                src="/meridian-assets/assets/catalogue/M247.webp"
                                width="180"
                                height="180"
                                alt=""
                            />
                            Fruit jellies
                        </a>
                        <a href="#pralines">
                            <img
                                src="/meridian-assets/assets/catalogue/P512.webp"
                                width="180"
                                height="180"
                                alt=""
                            />
                            Pralines
                        </a>
                        <a href="#parkur-mini">
                            <img
                                src="/meridian-assets/assets/catalogue/A517.webp"
                                width="180"
                                height="180"
                                alt=""
                            />
                            Parkur Mini
                        </a>
                    </div>
                </div>
            </div>
        </section>
    );
}
