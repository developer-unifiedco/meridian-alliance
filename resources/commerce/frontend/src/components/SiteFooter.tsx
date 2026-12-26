import { openCookiePreferences } from '../../../js/storefront/activity';
import './site-footer.css';

export function SiteFooter() {
    return (
        <footer className="site-footer" data-storefront-translate="">
            <div className="page-width footer-main">
                <div className="footer-brand">
                    <h2>Get trade updates</h2>
                    <p>Ask about availability and the latest range.</p>
                    <form className="footer-enquiry" id="trade-updates">
                        <label htmlFor="trade-email" className="sr-only">
                            Your email address
                        </label>
                        <input
                            id="trade-email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            placeholder="Email address…"
                            required
                        />
                        <button type="submit">Email us</button>
                    </form>
                    <p id="trade-updates-status" className="sr-only" role="status"></p>
                    <address>
                        Meridian Alliance FZ-LLC
                        <br />
                        Wholesale · UAE &amp; export
                        <br />
                        <a href="tel:+971589061925">+971 58 906 1925</a>
                    </address>
                </div>
                <div>
                    <h2>Menu</h2>
                    <a href="/categories">Categories</a>
                    <a href="/collections">Collections</a>
                    <a href="/brands">Brands</a>
                    <a href="/products#saved-products">Saved products</a>
                    <a href="/#milk-candies">Milk candies</a>
                    <a href="/#fruit-jellies">Fruit jellies</a>
                    <a href="/#pralines">Pralines</a>
                    <a href="/#parkur-mini">Parkur Mini</a>
                </div>
                <div>
                    <h2>Wholesale</h2>
                    <a href="/wholesale">Wholesale catalogue</a>
                    <a href="/meridian-assets/assets/Meridian_Russian_Catalogue_Without_Prices.pdf">
                        Download catalogue PDF
                    </a>
                    <a href="/#faq">FAQ</a>
                </div>
                <div>
                    <h2>About us</h2>
                    <a href="/#about">Meridian Alliance</a>
                    <button type="button" onClick={openCookiePreferences}>Cookie preferences</button>
                    <a href="mailto:meridianallianceuae@gmail.com">Email us</a>
                    <a href="https://wa.me/971589061925">WhatsApp us</a>
                </div>
            </div>
            <div className="page-width footer-bottom">
                <span>© Meridian Alliance FZ-LLC</span>
                <span>United Arab Emirates</span>
            </div>
        </footer>
    );
}
