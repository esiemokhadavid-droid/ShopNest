# ShopNest API contract (proposed)

This is an implementation contract for the future ShopNest WordPress plugin. These routes are **not implemented or connected yet**. Confirm and version the contract during plugin development. The public endpoints serve catalogue data; WordPress/WooCommerce and ShopNest admin endpoints require authentication and capability checks.

Base URL examples use `https://shopnest.example`. Replace with the configured HTTPS site URL after deployment.

## Authentication model

### Public storefront

The catalogue and product-detail GET endpoints are public and return published/enabled products only. They must not return merchant credentials or private affiliate network data.

### Same-origin WordPress admin

Use an authenticated WordPress login session cookie and WordPress REST nonce:

```http
Cookie: wordpress_logged_in_...
X-WP-Nonce: <short-lived WordPress REST nonce>
```

The nonce is not a password or API secret. WordPress must also verify the required capability on every route. Do not store a password, Application Password, WooCommerce consumer key, or bearer token in browser JavaScript or `localStorage`.

### Server-to-server integration

WooCommerce REST API credentials, if used by a BFF or import job, are stored server-side only and transmitted over HTTPS. Do not call privileged `/wc/v3` routes directly from the public browser.

## Shared response conventions

- JSON request and response bodies use UTF-8.
- Product and event identifiers are stable. `wp_id` is the WordPress/WooCommerce post ID; `id` is the public slug/string ID used by the current storefront's detail lookup.
- Paginated list routes accept `page` (default `1`) and `per_page` (default `12`, maximum `100`). Return `X-WP-Total` and `X-WP-TotalPages` headers where appropriate.
- Prices are decimal strings with an explicit ISO currency code. NGN and USD are never converted or compared across currencies.
- Use normal HTTP status codes. Validation errors return `400`; unauthenticated requests return `401`; insufficient permissions return `403`; missing IDs/slugs return `404`; unexpected failures return `500` with a safe message and server-side request ID.
- Never return credentials, raw IP addresses, full referrer URLs, or internal exception traces.

## Public catalogue

### `GET /wp-json/shopnest/v1/catalog`

Return published and enabled ShopNest catalogue listings.

| Query parameter | Type | Meaning |
| --- | --- | --- |
| `search` | string | Search product name, description, and category |
| `category` | string | WooCommerce category slug |
| `currency` | `NGN` or `USD` | Filter to one displayed currency |
| `orderby` | `date`, `title`, or `price` | Optional ordering |
| `order` | `asc` or `desc` | Sort direction; defaults to `desc` for date |
| `page` | integer | Page number |
| `per_page` | integer | Page size, maximum 100 |

When `orderby=price`, require a single `currency` filter. Reject or ignore ambiguous cross-currency sorting; do not compare a naira amount to a dollar amount.

Example response:

```json
{
  "items": [
    {
      "id": "everyday-linen-tote",
      "wp_id": 321,
      "slug": "everyday-linen-tote",
      "title": "Everyday Linen Tote",
      "description": "A lightweight carryall for daily essentials.",
      "details": ["Seller details verified 2026-11-18"],
      "category": {
        "id": 14,
        "name": "Fashion",
        "slug": "fashion"
      },
      "price": {
        "amount": "18500.00",
        "currency": "NGN"
      },
      "product_type": "physical",
      "merchant": {
        "id": 7,
        "name": "Example Merchant"
      },
      "destination": "Nigeria",
      "image": {
        "id": 604,
        "url": "https://shopnest.example/wp-content/uploads/product.jpg",
        "alt": "Neutral-toned everyday tote bag"
      },
      "purchase_url": "https://shopnest.example/go/everyday-linen-tote",
      "affiliate_disclosure": "ShopNest may earn a commission from qualifying purchases. You buy from the merchant."
    }
  ],
  "page": 1,
  "per_page": 12,
  "total": 1,
  "total_pages": 1
}
```

This example is illustrative only; it is not a live product or verified merchant.

### `GET /wp-json/shopnest/v1/products/{id}`

Return one published/enabled product using the same product schema as the catalog item. Return `404` for draft, disabled, deleted, or unknown products. The endpoint must not reveal hidden admin-only fields.

### `GET /wp-json/wc/v3/products/categories`

WooCommerce's native category list endpoint. Use only fields needed by the storefront/admin. If the public catalogue endpoint already supplies category names/slugs, the storefront need not make a second request.

## Authenticated product management

Use WooCommerce's native product API for standard product fields and the ShopNest plugin routes for merchant, affiliate, currency, and status metadata. Production implementation must test the current WooCommerce version and custom metadata registration.

| Method and route | Purpose | Required access |
| --- | --- | --- |
| `GET /wp-json/wc/v3/products` | Search/list products, including drafts for authorized staff | `manage_woocommerce` or mapped ShopNest product capability |
| `POST /wp-json/wc/v3/products` | Create product | Product create capability |
| `PUT /wp-json/wc/v3/products/{id}` | Update product | Product edit capability for that product |
| `DELETE /wp-json/wc/v3/products/{id}` | Delete product | Product delete capability |
| `GET /wp-json/wc/v3/products/categories` | List product categories | Product read capability |
| `POST /wp-json/wc/v3/products/categories` | Create category if ShopNest permits it | Product/category management capability |

Native WooCommerce product fields should include `name`, `type: "external"` for affiliate catalogue entries, `description`, `short_description`, `status`, `categories`, and `images`. Use registered, permission-protected metadata for ShopNest-specific fields. Do not place affiliate destinations in unvalidated arbitrary metadata.

Example ShopNest product fields to send through the plugin's protected product route or registered WooCommerce metadata:

```json
{
  "shopnest_price_amount": "18500.00",
  "shopnest_currency": "NGN",
  "shopnest_product_type": "physical",
  "shopnest_destination": "Nigeria",
  "shopnest_enabled": true,
  "shopnest_merchant_id": 7,
  "shopnest_affiliate_link_id": 42
}
```

The server validates decimals, allowed currencies, category and attachment ownership/existence, status transitions, merchant/link relationships, and the current user's capabilities. Create products as drafts by default. The `shopnest_enabled` flag must not override a non-published WordPress product status.

## Media uploads

### `POST /wp-json/wp/v2/media`

Upload an image to the WordPress Media Library using an authenticated WordPress session, `X-WP-Nonce`, and `upload_files` capability.

```http
POST /wp-json/wp/v2/media
Content-Disposition: attachment; filename="linen-tote.webp"
Content-Type: image/webp
X-WP-Nonce: <nonce>
```

The response contains the attachment `id`, `source_url`, and media metadata. Save the attachment ID on the product; use the returned URL for display. Enforce server-side MIME/signature checks, file-size and dimension limits, and allowed image formats. Do not send base64 data URLs or store uploaded image bytes in `localStorage`.

The admin can set image alt text using the authenticated media update endpoint:

```http
POST /wp-json/wp/v2/media/{id}
Content-Type: application/json
X-WP-Nonce: <nonce>

{"alt_text":"Neutral-toned everyday tote bag"}
```

## Merchant and affiliate-link management

These are custom plugin routes. Every write and admin read uses an authenticated session and `permission_callback` capability checks.

| Method and route | Purpose | Required access |
| --- | --- | --- |
| `GET /wp-json/shopnest/v1/merchants` | List merchants for product/link editing | `manage_shopnest_catalog` |
| `POST /wp-json/shopnest/v1/merchants` | Create merchant and approved host | `manage_shopnest_catalog` |
| `PUT /wp-json/shopnest/v1/merchants/{id}` | Update or disable merchant | `manage_shopnest_catalog` |
| `GET /wp-json/shopnest/v1/affiliate-links` | List links and associated products/merchants | `manage_shopnest_catalog` |
| `POST /wp-json/shopnest/v1/affiliate-links` | Create validated affiliate link and stable slug | `manage_shopnest_catalog` |
| `PUT /wp-json/shopnest/v1/affiliate-links/{id}` | Update destination or enablement | `manage_shopnest_catalog` |
| `DELETE /wp-json/shopnest/v1/affiliate-links/{id}` | Disable/remove link safely | `manage_shopnest_catalog` |

Example create-link request:

```json
{
  "product_id": 321,
  "merchant_id": 7,
  "destination_url": "https://merchant.example/offer?affiliate=approved-code",
  "status": "active"
}
```

The server verifies an HTTPS URL, normalized host against the merchant's allowlist, valid product and merchant records, a unique generated slug, and the user's capability. Do not let clients choose a redirect destination at click time.

### Outbound redirect: `GET /go/{slug}`

Look up the saved active link, revalidate its merchant and allowlisted host, record an outbound click, and redirect to the stored affiliate URL. Return `404` or a safe unavailable page if the slug is unknown, disabled, or invalid. Never implement this as `?url=<arbitrary URL>`.

## Click analytics

### `GET /wp-json/shopnest/v1/analytics/clicks`

Requires `view_shopnest_analytics`. This route reports counts derived from click events only.

| Query parameter | Type | Meaning |
| --- | --- | --- |
| `from` | ISO 8601 date/time | Inclusive start |
| `to` | ISO 8601 date/time | Exclusive end |
| `group_by` | `day`, `product`, `merchant`, or `source` | Grouping dimension |
| `product_id` | integer | Optional product filter |
| `merchant_id` | integer | Optional merchant filter |

Example:

```json
{
  "metric": "outbound_clicks",
  "from": "2026-11-01T00:00:00Z",
  "to": "2026-12-01T00:00:00Z",
  "group_by": "day",
  "items": [
    {"date": "2026-11-01", "clicks": 12},
    {"date": "2026-11-02", "clicks": 9}
  ],
  "source": "ShopNest redirect logs",
  "conversions_included": false,
  "commissions_included": false
}
```

Never label clicks as visits that converted, confirmed sales, payable commissions, or payouts. Add a future conversion/import endpoint only after an affiliate network supplies an authenticated, documented feed and the records retain network/source, currency, event time, and verification state.

## Validation and error example

Reject invalid input rather than silently saving or returning a success-shaped response.

```json
{
  "code": "shopnest_invalid_affiliate_host",
  "message": "The destination host is not approved for this merchant.",
  "data": {
    "status": 400
  }
}
```

Server-side checks include:

- Required fields, length limits, valid UTF-8, numeric decimal ranges, and `NGN`/`USD` allowlist.
- Valid WooCommerce product/category IDs, product status, image attachment, merchant, and link relationships.
- HTTPS-only affiliate destinations with normalized host allowlisting; prevent open redirects and unsafe schemes.
- WordPress capability checks for the exact operation, including access to the target product.
- Safe sanitization and output escaping, upload restrictions, request rate limits, and audit events for admin changes.

## Frontend connection checklist

1. Configure the production storefront to request `GET /wp-json/shopnest/v1/catalog` and product details from the public API.
2. Map the response to the existing `scrip.js` model. Preserve category filtering, search, product detail rendering, disclosure, and currency display.
3. Use `purchase_url` from the API for seller buttons. Open it with `rel="noopener noreferrer"` and retain a clear affiliate disclosure.
4. Display the API's explicit currency and amount. Do not calculate or infer exchange rates; price-sort only within one selected currency.
5. Serve the protected admin UI from WordPress or a same-origin protected route. Use session cookie plus nonce; send no passwords or API secrets.
6. Upload the image to `/wp/v2/media`, then save its attachment ID with the product.
7. Replace product and settings `localStorage` persistence with authenticated API requests. Keep localStorage strictly for demo mode.
8. On public API errors, show a clear unavailable state. Never substitute demo products in a production build.
9. Verify all operations and permission failures against a staging WordPress/WooCommerce site before describing the backend as connected.
