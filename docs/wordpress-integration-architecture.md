# ShopNest WordPress and WooCommerce production architecture

## Status and scope

This is a proposed integration design, not a connected backend. The current project is a static HTML/CSS/JavaScript storefront and a demonstration dashboard. `catalog-data.js` contains six fictional products, `scrip.js` reads the storefront catalogue, and `admin.js` stores dashboard changes in browser `localStorage`. None of these files currently calls WordPress.

Keep the existing storefront and styles. Build the production integration as a WordPress plugin and migrate the dashboard behind WordPress authentication. Do not publish the current unauthenticated dashboard as a production admin tool. The REST contract is in [shopnest-api.md](./shopnest-api.md).

## Target architecture

```text
Public browser
  └─ GET public ShopNest catalogue API
       ├─ WordPress + WooCommerce products and product categories
       ├─ ShopNest plugin: merchant and affiliate-link records
       └─ ShopNest plugin: outbound-click events

Authenticated ShopNest admin (same WordPress origin)
  └─ WordPress login cookie + REST nonce
       ├─ WooCommerce product and category REST APIs
       ├─ WordPress Media REST API
       └─ permission-checked ShopNest management APIs

Affiliate click
  └─ GET /go/{slug} → validate enabled link and merchant host
       ├─ record an outbound click
       └─ redirect to the saved HTTPS affiliate destination
```

The browser must never call privileged WooCommerce endpoints using consumer keys, application passwords, or other long-lived credentials. If the admin must be hosted on a different origin, use a server-side backend-for-frontend (BFF) that keeps WordPress credentials on the server; do not make a secret safe by enabling CORS.

## Data ownership and storage

Use the WordPress-configured database table prefix; never assume it is `wp_`. Let WordPress and WooCommerce manage their own tables through supported APIs. Do not write directly to core tables.

| ShopNest data | Production source of truth |
| --- | --- |
| Products, descriptions, status, and product type | WooCommerce products (`product` post type), accessed through WooCommerce APIs |
| Product categories | WooCommerce `product_cat` taxonomy |
| Product images and alt text | WordPress Media Library attachments |
| Administrators and roles | WordPress users and capabilities |
| Merchant records | ShopNest plugin table |
| Affiliate destinations and branded slugs | ShopNest plugin table |
| Outbound-click events | ShopNest plugin analytics table |
| Product listing amount and currency | ShopNest product metadata, exposed by the ShopNest API |
| Site contact and display settings | WordPress options, managed with capability checks |

WooCommerce product records are commonly stored in core posts, post metadata, and term relationships; storage details can evolve. Use WooCommerce product objects and REST APIs rather than depending on those implementation details.

### ShopNest plugin tables

Create these tables with `$wpdb->prefix` and WordPress's supported schema-upgrade approach (for example `dbDelta`). Add a plugin schema-version option and make upgrades repeatable. Use indexes and validate references in plugin code; avoid foreign keys that make upgrades or table-prefix portability brittle.

#### `{prefix}shopnest_merchants`

| Column | Type | Purpose |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` primary key | Internal merchant ID |
| `name` | `VARCHAR(190)` | Display name |
| `website_url` | `TEXT` | Canonical HTTPS merchant site |
| `allowed_host` | `VARCHAR(253)` | Normalized host allowed for redirects |
| `status` | `VARCHAR(16)` | `active` or `disabled` |
| `created_at`, `updated_at` | `DATETIME` UTC | Audit timestamps |

#### `{prefix}shopnest_affiliate_links`

| Column | Type | Purpose |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` primary key | Internal link ID |
| `product_id` | `BIGINT UNSIGNED` | WooCommerce product post ID |
| `merchant_id` | `BIGINT UNSIGNED` | ShopNest merchant ID |
| `slug` | `VARCHAR(100)` unique | Stable public redirect identifier |
| `destination_url` | `TEXT` | HTTPS affiliate URL; never accepted from a redirect request |
| `status` | `VARCHAR(16)` | `active` or `disabled` |
| `created_by` | `BIGINT UNSIGNED` | WordPress user ID for audit |
| `created_at`, `updated_at` | `DATETIME` UTC | Audit timestamps |

Index `product_id`, `merchant_id`, and `status`. Enforce product/merchant existence, unique slugs, HTTPS URLs, and destination-host membership in the merchant allowlist in application code.

#### `{prefix}shopnest_click_events`

| Column | Type | Purpose |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` primary key | Event ID |
| `link_id` | `BIGINT UNSIGNED` | Affiliate link clicked |
| `product_id` | `BIGINT UNSIGNED` | Product at click time |
| `occurred_at` | `DATETIME` UTC | Click time |
| `source` | `VARCHAR(80)` nullable | Validated campaign/source label, if supplied |
| `referrer_host` | `VARCHAR(253)` nullable | Referrer host only, subject to privacy policy |

Index `(link_id, occurred_at)`, `(product_id, occurred_at)`, and `occurred_at`. Do not store raw IP addresses, full referrer URLs, credentials, or customer data by default. Define consent, retention, access, and deletion policies before collection. A click is an outbound visit only; it is not evidence of an order, conversion, or commission.

### Product fields and currency

Use WooCommerce product IDs as the stable backend identifiers. Expose both numeric `wp_id` and a string `id`/slug so the existing storefront's string-based detail lookup can be adapted without losing compatibility.

The ShopNest product contract should include:

- WooCommerce product fields: name, description, short description, status, product type, category IDs, and image attachment IDs.
- ShopNest metadata: `shopnest_price_amount` as a decimal string, `shopnest_currency` as `NGN` or `USD`, destination/availability notes, and demo flag only for seed fixtures.
- Affiliate link relation: merchant ID and the branded `/go/{slug}` URL. Keep the actual affiliate destination editable only through permission-checked admin routes.

WooCommerce has a store currency setting; it does not natively guarantee independently entered NGN and USD prices for every product. For this affiliate catalogue, do not convert currencies. Choose and test one of these approaches before implementation:

1. Use a maintained WooCommerce multi-currency extension that supports manually set fixed prices per product and disable automatic conversion; or
2. Keep the listing amount/currency in ShopNest metadata and have the ShopNest catalogue API render those exact values. Treat them as display/reference prices, not a ShopNest checkout price.

The public API must return the actual stored currency alongside the amount. Price sorting is only defined within one currency; never compare a naira amount to a dollar amount as if they shared a scale. No checkout or payment flow is part of this affiliate integration.

## Authentication and authorization plan

1. Install and secure WordPress. Require HTTPS, unique administrator accounts, strong passwords, two-factor authentication, least privilege, backups, and supported WordPress/WooCommerce/plugin versions.
2. Build the admin interface as a WordPress admin page or same-origin page available only to authenticated users. Keep WordPress as the identity provider; do not add a JavaScript password form or store credentials in browser storage.
3. Use WordPress REST cookie authentication with an `X-WP-Nonce` for same-origin admin requests. A nonce mitigates CSRF; it is not a substitute for checking permissions.
4. Define and assign a least-privilege capability such as `manage_shopnest_catalog`. Use native WooCommerce product capabilities for product operations, `upload_files` for media, and a separate capability such as `view_shopnest_analytics` for click reports. Check the required capability in every custom route's `permission_callback`.
5. For a separate-origin admin, put credentials in a server-side BFF secret store and have the browser authenticate to that BFF using a secure session. Do not expose WooCommerce REST consumer keys, WordPress Application Passwords, bearer tokens, or signing secrets in HTML, JavaScript, localStorage, or public build variables.
6. Log administrative changes without logging secrets. Rate-limit sensitive endpoints, validate requests server-side, and return non-sensitive error messages.

Do not treat hidden navigation or client-side role checks as authorization. WordPress REST permission checks must protect every read and write operation.

## Product and image management

- Use WooCommerce REST API/product objects to create, edit, publish, unpublish, and delete products. Use `draft` until a listing's merchant, image rights, price/currency, and outbound link have been reviewed.
- Use WooCommerce product categories (`product_cat`) and validate category IDs on the server.
- Upload product files through the WordPress Media REST API. Require an authenticated WordPress session with `upload_files`; validate file type, size, and image dimensions server-side. Associate the resulting attachment ID with the product.
- Do not save image data URLs in product metadata or `localStorage`. Store images in the Media Library and return the public media URL for rendering.
- Validate names, descriptions, decimal prices, allowed currency, product type, image IDs, category IDs, merchant ID, HTTPS affiliate URL, and merchant host on the server. Sanitize on input and escape on output.
- Only show published/enabled products from the public catalogue API. Disable a product or affiliate link server-side to prevent the customer page and redirect route from using it.

## Affiliate link and click flow

1. An authorized administrator creates or edits a merchant and links its approved HTTPS host to the merchant record.
2. The administrator assigns a validated affiliate destination URL to a WooCommerce product and merchant. The plugin generates a unique stable slug.
3. The public product response contains ShopNest's `/go/{slug}` URL, not a destination URL supplied by the browser.
4. On `/go/{slug}`, the plugin looks up the active link, verifies the merchant is active, revalidates the HTTPS URL and allowlisted host, records one outbound click, then redirects to the saved URL.
5. Invalid, disabled, or unknown slugs return an error or not-found page; they must never redirect to an arbitrary request parameter.
6. Analytics report outbound click counts only. Add conversion or commission data only through a documented affiliate-network integration/import that identifies its source and verified status. Do not infer either from clicks.

## Connecting the existing frontend

1. Keep `index.html`, `style.css`, `scrip.js`, and `catalog-data.js`. Preserve the existing DOM, brand, and responsive styling.
2. Add a small frontend API adapter that fetches the public ShopNest catalogue endpoint and maps its response to the fields already used by `scrip.js`: `id`, `title`, `category`, `description`, `price`, `currency`, `merchant`, `destination`, `image`, `imageAlt`, `details`, `affiliateUrl`, `productType`, and `enabled`.
3. Update `scrip.js` to initialize from the API adapter, then retain its search, category filter, currency filter, sorting, details, and disclosure UI. Render API-provided values as untrusted text; continue escaping text and validate URLs.
4. Preserve `catalog-data.js` as a clearly labelled local development fixture only. In production, do not silently substitute fictional seed products or example.com URLs if the API fails; show an explicit catalogue-unavailable state. Select demo/live mode through a deployment setting, not a secret embedded in JavaScript.
5. Refactor `admin.js` storage operations to authenticated API calls. Keep the current localStorage implementation only for a separately identified demonstration mode. Product edits should call WooCommerce or ShopNest management routes; image upload should upload to WordPress Media first and then save the attachment ID.
6. Enqueue or serve the admin assets only through a WordPress-protected admin page. Supply the REST base URL and a short-lived REST nonce using WordPress's supported enqueue/localization mechanism. Never pass API secrets to the page.
7. Test same-origin session expiry, missing/invalid nonce, insufficient capabilities, invalid product fields, denied upload types, disabled links, redirect allowlisting, API errors, and mobile layouts against staging before production.

## Implementation sequence

1. **Provision staging:** create a staging WordPress site with HTTPS, supported PHP/database versions, private backups, and a non-production hostname. Confirm current WordPress and WooCommerce requirements.
2. **Configure WordPress and WooCommerce:** set locale/timezone and store settings; decide NGN base currency and the fixed-price strategy for USD listings. Disable checkout/payment features that ShopNest will not use.
3. **Build the ShopNest plugin:** register schema upgrades, product metadata, merchant/link tables, custom capabilities, REST routes, redirect route, validation, and click recording. Do not edit core tables.
4. **Create roles and access:** use WordPress accounts and least-privilege capabilities; add two-factor authentication and verify authorization on every route.
5. **Add API contract and tests:** implement the public catalogue/detail endpoints and protected admin endpoints described in [shopnest-api.md](./shopnest-api.md). Add permission, validation, redirect, and privacy tests.
6. **Connect media and products:** test attachment uploads, WooCommerce create/update/publish operations, category assignment, and both NGN/USD display values with no conversion.
7. **Migrate sample data deliberately:** keep demo records marked unpublished/demo; only publish offers after verifying merchant terms, image rights, destinations, price currency, and affiliate URL.
8. **Adapt the existing frontend:** introduce the API adapter, preserve the current design and filtering UX, add explicit loading/error states, and ensure the live build never falls back to demo data.
9. **Adapt the admin dashboard:** replace localStorage CRUD with authenticated REST requests, protect the dashboard with WordPress access controls, and remove all demo analytics from production views.
10. **Verify staging, then launch:** test permissions and security cases, backups/restore, mobile and desktop behavior, outbound redirects, click reporting, and logs. Promote configuration and code—not staging data—to production.

## Production acceptance gates

- A public catalogue request reads published backend products and contains no privileged credentials.
- An anonymous request cannot create, change, upload, publish, or delete catalogue data.
- An authenticated user without the required capability is denied even when calling routes directly.
- Admin routes reject invalid currency, price, category, image, merchant, and affiliate URL values.
- Redirect requests cannot choose their destination and cannot reach an unapproved host.
- Click reporting counts outbound redirects only and contains no invented sales or commission values.
- NGN and USD prices remain the exact separately stored amounts; no exchange rate is applied.
- API outages are visible and do not render the fictional seed catalogue as real offers.
- The existing storefront design remains intact, and no production password/API secret is stored in browser code or `localStorage`.
