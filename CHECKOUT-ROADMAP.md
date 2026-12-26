# Meridian checkout and customer operations

Work through these tasks in order. Each task has a shopper or staff workflow to verify before moving on.

## 1. Meridian shopping bag and checkout

- [x] Bring the bag, delivery address, payment, and checkout recovery screens into the Meridian design. Keep the common storefront header.
- [x] Separate the item total, discount, delivery fee, and order total. Show when an address is needed to calculate the delivery fee and order total.
- [x] Verify rendered empty bags, unavailable items, payment methods, pending payments, and expired stock holds. Reuse the current checkout routes, quote calculations, and payment handlers.
- [ ] Complete the mobile and desktop browser walkthrough. The build, type checks, and server-rendered checks passed. The current environment could not launch a browser.

## 2. Delivery, payment, and VAT

- [x] Checked market area rates, standard fallback, and the free-delivery boundary after discounts with isolated PHP fixtures.
- [x] Retained MyFatoorah online payment and country-specific cash on delivery. Checked the AED gateway request with a mocked provider and checked payment-method visibility.
- [x] Added a VAT registration gate. Collection is off unless registration is confirmed in configuration and collection is enabled in admin.
- [ ] Verify each market against the live sandbox, including pending callbacks, retries, and the order receipt.

## 3. Customer registration and account access

- [x] Connected email/password registration, sign-in, verification, and password reset to the customer flow alongside Google sign-in.
- [x] Preserved the checkout destination through registration and Google profile completion. Kept the shopping bag in the existing storefront storage.
- [x] Added a two-step signup and a Google contact-and-address screen. Qatar uses the numbered address format, the UAE uses emirate and area fields, and other active countries use an international address. Saved addresses are available at checkout.
- [ ] Verify registration confirmation and reset emails through the configured mail transport. Exercise Google OAuth, expired or reused links, and the return to checkout.

## 4. Country-specific Offers admin

- [x] Added **Offers** for fixed or percentage codes and product-variant offers by country. Staff can edit codes, pause them, clear product offer prices, and optionally schedule both.
- [x] Reused market pricing and the checkout discount engine. Codes apply to the effective merchandise subtotal. Delivery eligibility uses the subtotal after the code.
- [ ] Verify offer and code persistence and the resulting prices from the product page through the order receipt on the deployed database.

## 5. Confirmation, cancellation, returns, and refunds

- [x] Retained the order confirmation and customer/admin workflows for cancellation, full or partial returns, and refund recording.
- [x] Added queued emails for cancellations, return requests and decisions, completed returns, and recorded refunds. Confirmation and updates are separate from marketing consent.
- [ ] Verify provider settlement, actual email delivery, rejection, full and partial refunds, and retries end to end.

## 6. Customer details and marketing consent

- [x] Kept buyers and non-buyers in **Customers**. Captured name, email, mobile, country, and area with a contact-data consent checkbox. Google customers provide missing details in their profile.
- [x] Added a separate, unchecked marketing option, account preferences, signed unsubscribe links, and timestamps for opt-in and withdrawal.
- [ ] Verify stored preferences and the signed unsubscribe flow against the deployed database and mail configuration.

## 7. Cookie consent and storefront activity

- [x] Added essential-only and analytics choices plus a footer control to change the choice. No optional tracking starts before analytics consent.
- [x] Added market-specific visits, product views, searches, cart snapshots, and abandonment tracking. Analytics records use random visitor IDs and avoid account details. Only recognized catalogue words are retained from search terms.
- [x] Defined abandoned carts as nonempty carts inactive for at least 24 hours. Confirmed bag checkout converts its tracked cart. Scheduled 365-day retention for anonymous activity.
- [ ] Verify browser storage, consent changes, and activity aggregation on a running installation.

## 8. Country reports and Excel export

- [x] Added date- and country-filtered reports for visitors, registrations, abandoned carts, and orders. Reports also show view and search counts.
- [x] Added authenticated, active-admin-only XLSX export and audit records. Verified package structure and that formula-like strings remain text cells.
- [ ] Run the database-backed report and permission tests in the deployed environment.

## 9. Launch verification

- [x] Verified PHP syntax, route registration and guards, TypeScript, both builds, rendered-page checks, isolated calculations, and workbook generation.
- [ ] Apply the new migration on the intended environment. The workspace has no PDO database driver, and the PHP test runner lacks DOM and XMLWriter. Browser startup is also blocked.
- [ ] On staging, run checkout with the approved countries and payment methods, Google and email/password sign-in, transactional email, returns, and staff export. Check the queue worker and scheduler.
- [ ] Leave `MERIDIAN_VAT_REGISTRATION_CONFIRMED` unset or false unless VAT registration has been confirmed.
