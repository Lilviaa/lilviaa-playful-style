# Freebies (Buy 2, Get 1 Free) — Backend Handover Guide

This document specifies every backend requirement, data structure, validation rule, API contract, and frontend integration point needed to connect the **Freebies – Buy 2, Get 1 Free** frontend implementation to production APIs.

> **Status:** Frontend implementation is complete using a development-only mock adapter. **Mock data and frontend-only offer activation are disabled in production builds** (`import.meta.env.PROD` unless `VITE_ENABLE_FREEBIES_MOCK=true` is explicitly set). No backend files, database schemas, API routes, or Razorpay integrations were modified in this branch (`dev`).

---

## 1. Freebies Settings Data Structure

Recommended table: `freebies_settings` (singleton row or active config record).

| Field | Type | Constraints / Default | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | Settings record ID |
| `enabled` | `BOOLEAN` | NOT NULL DEFAULT `false` | Enables/disables the offer |
| `eligible_category_id` | `UUID` | FK -> `categories.id`, nullable when disabled | Single eligible category ID |
| `required_quantity` | `INTEGER` | NOT NULL DEFAULT `2`, CHECK `= 2` | Fixed minimum eligible quantity |
| `reward_category_id` | `UUID` | FK -> `categories.id`, NOT NULL | Fixed default `Freebies` category ID |
| `reward_quantity` | `INTEGER` | NOT NULL DEFAULT `1`, CHECK `= 1` | Fixed max free products per order |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | Last modification timestamp |
| `updated_by` | `UUID` | FK -> `users.id`, nullable | Admin/owner who saved settings |

---

## 2. Eligible Category ID

- Only **one** regular product category can be selected as eligible at a time.
- The backend **must reject** any attempt to set `eligible_category_id` equal to `reward_category_id` (the `Freebies` category).
- Validate that `eligible_category_id` exists in `categories`.

---

## 3. Default Freebies Category Creation & Identification

- The frontend identifies the Freebies category using:
  1. Stable category `id` (when known)
  2. Normalized `slug === "freebies"` (preferred)
  3. Normalized `name === "freebies"` (fallback only when `slug` is absent)
- **Backend action required:**
  - Ensure a single canonical `categories` row exists with `slug = 'freebies'` and `name = 'Freebies'` (do not create duplicates).
  - Recommended: mark it with a boolean flag such as `is_reward_only = true` or `is_hidden_from_storefront = true` so filtering does not rely solely on slug/name strings.
  - Prevent deletion or slug modification of the canonical Freebies category while referenced by `freebies_settings`.

---

## 4. Offer Enable / Disable Status

- `enabled = false` immediately hides the offer from all customer carts and prevents adding or redeeming freebies on checkout/orders.
- `GET /api/v1/freebies/settings` should return the active settings safely for public storefront clients (or a trimmed public subset containing `enabled`, `eligible_category_id`, `eligible_category_slug`, `eligible_category_name`, `required_quantity`, `reward_category_slug`, `reward_quantity`).

---

## 5. Required Product Quantity

- Fixed at **`2`** for the initial release.
- Reject invalid values (`!= 2`) on admin update until multi-tier campaigns are in scope.

---

## 6. Reward Quantity

- Fixed at **`1`** free product per order.
- Enforce server-side so no client can claim 2+ free products in one order.

---

## 7. Fetching Available Free Products

- Regular storefront endpoints (`GET /api/v1/products`, `GET /api/v1/products/featured`) must **exclude** Freebies products.
- Provide a dedicated endpoint: **`GET /api/v1/freebies/products`**
  - Returns only **published** products belonging to `reward_category_id` (`Freebies`).
  - Include variant details (`id`, `size`, `sku`, `stock`, `available_stock`, `price_override`), images, and original `price` / `compareAt` for strikethrough display.
  - Keep existing `GET /api/v1/admin/products` returning **all** products including Freebies so admins manage them through the existing Products page.

---

## 8. Product Variant & Stock Validation

- Validate on reward selection AND again on order creation:
  - `product.status === 'published'`
  - `product.category_id === settings.reward_category_id`
  - `product_variant` belongs to `product`
  - `available_stock = stock - reserved_stock >= 1`
- Reject out-of-stock or archived/draft products with HTTP `400` / `409`.

---

## 9. Cart Eligibility Validation

Calculate eligibility exclusively on the server using authoritative database prices and category IDs:

- Offer must be `enabled = true`.
- Sum `quantity` across all paid cart line items whose `product.category_id === settings.eligible_category_id`.
- Rules to enforce:
  - Two quantities of the same eligible product **qualify**.
  - Two different eligible products **qualify**.
  - Products from unrelated categories **do not count**.
  - Freebie products (or any ₹0 line items) **do not count** toward eligibility.
  - Minimum eligible quantity is `2`; maximum free products per order is `1`.
  - Customers **may** checkout without claiming a free product.

---

## 10. Adding a Free Product to an Order

- Recommended order payload extension for `POST /api/v1/orders/`:
  ```json
  {
    "freebie_variant_id": "uuid-of-selected-freebie-variant"
  }
  ```
- Do **not** trust a client-supplied `unit_price: 0` inside `items[]`.
- Always pass the selected reward via a dedicated field (`freebie_variant_id`) and validate it server-side before inserting the order item with `unit_price = 0`, `is_freebie = true` (or equivalent column/flag), and `quantity = 1`.

---

## 11. Removing Invalid Free Products

- If a customer's cart/session stores a `freebie_variant_id` and:
  - Eligible quantity drops below `2`, OR
  - Offer is disabled, OR
  - Eligible category changes so the cart no longer qualifies, OR
  - Variant becomes out of stock or unpublished,
- The server should strip/reject the invalid freebie and return a clear reason code so the frontend can display:
  > `"Your free gift was removed because the offer requires 2 eligible products."`

---

## 12. Server-Side ₹0 Pricing Validation

- Ignore any client-submitted `unit_price` for both regular and free items.
- For regular items: compute price from DB `products` / `product_variants`.
- For the validated freebie item: force `unit_price = 0`, `line_total = 0`, `quantity = 1` strictly on the server.
- Never allow a client to submit a non-freebie product via `freebie_variant_id`.

---

## 13. Inventory Deduction

- Reserve/deduct `1` unit from the selected freebie variant's `stock` / `reserved_stock` atomically inside the same order creation & payment confirmation transaction used for regular items.
- Restore reserved stock if payment fails or the order is cancelled, matching existing inventory behavior.

---

## 14. Payment Amount Validation

- Recompute `subtotal`, `discount` (coupons), `taxable_amount`, `shipping`, `gst`, and `total` strictly on the server **excluding** the ₹0 freebie from payable totals.
- Do not change existing coupon, shipping, GST, or Razorpay signature verification logic.
- Ensure Razorpay order `amount` matches the server-computed payable total in paise.

---

## 15. Preventing Direct Free Product Purchases

- **`POST /api/v1/cart`**: Reject adding any variant whose product belongs to `Freebies` (`403` / `400`).
- **`POST /api/v1/orders/`**: Reject any entry in regular `items[]` whose product belongs to `Freebies` (`403` / `400`).
- **`GET /api/v1/products/{slug}`**: Return `404` for non-admin callers requesting a Freebies product slug (admins still need access for preview/management).
- Frontend already blocks direct PDP purchase (`FreebieExclusiveProductView`) and guards `ProductCard` actions as defense-in-depth.

---

## 16. Storefront Filtering & Pagination

Currently, `backend/app/api/v1/products.py` returns products from ALL published categories, including `freebies`. While the frontend now filters them out using a shared utility (`src/lib/freebies/freebies-filter.ts`), server-side filtering is **mandatory** for accurate counts and pagination:

- **`GET /api/v1/products`**:
  - Exclude rows where `categories.slug = 'freebies'` (or `categories.is_reward_only = true`).
  - If `category=freebies` is explicitly queried on the public endpoint, return `[]` or `404`.
  - Apply filtering **before** `range(offset, offset + limit - 1)` so pagination and total counts stay accurate.
- **`GET /api/v1/products/featured`**: Exclude Freebies products before `.limit(8)`.
- **`GET /api/v1/categories`**: Exclude the Freebies category from public storefront responses (or return an `is_reward_only: true` field and add `?include_reward=true` for admin calls).
- **`GET /api/v1/cart`**: Include `category_id` and `category_slug` inside `product_variants.products` so cart eligibility does not require a secondary catalog lookup on the frontend.

---

## 17. Suggested API Request & Response Examples

### A. Get Freebies Settings (Public & Admin)
`GET /api/v1/freebies/settings`

Response `200 OK`:
```json
{
  "enabled": true,
  "eligible_category_id": "2c8b2c4e-8f1d-4d6f-9c2a-7e3f5b1a8c90",
  "eligible_category_slug": "ethnic-shirt",
  "eligible_category_name": "Ethnic Shirt",
  "required_quantity": 2,
  "reward_category_id": "7f9e1a3b-4c5d-4e6f-8a9b-1c2d3e4f5a6b",
  "reward_category_slug": "freebies",
  "reward_category_name": "Freebies",
  "reward_quantity": 1,
  "updated_at": "2026-12-25T07:30:00Z"
}
```

### B. Update Freebies Settings (Admin / Owner only)
`PUT /api/v1/freebies/settings`

Request:
```json
{
  "enabled": true,
  "eligible_category_id": "2c8b2c4e-8f1d-4d6f-9c2a-7e3f5b1a8c90"
}
```

Response `200 OK`: same schema as `GET /api/v1/freebies/settings`.

Error `400 Bad Request` (if `eligible_category_id` is the Freebies category):
```json
{
  "detail": "The Freebies reward category cannot be selected as the eligible category."
}
```

### C. Get Available Freebie Products (Public)
`GET /api/v1/freebies/products`

Response `200 OK`: array matching existing `PublicProductResponse` schema (see `backend/app/models/public_product.py`).

### D. Validate Cart Eligibility (Optional Helper Endpoint)
`POST /api/v1/freebies/validate`

Request:
```json
{
  "items": [
    { "product_variant_id": "uuid-1", "quantity": 2 }
  ],
  "freebie_variant_id": "uuid-freebie-1"
}
```

Response `200 OK`:
```json
{
  "eligible": true,
  "eligible_count": 2,
  "required_quantity": 2,
  "remaining_count": 0,
  "selected_freebie_valid": true,
  "removed_reason": null
}
```

---

## 18. Frontend Integration Points & File Paths

Replace the mock adapter inside **`frontend/src/lib/freebies/freebies-service.ts`**:

- Swap `export const freebiesService: FreebiesServiceAdapter = mockFreebiesAdapter;` with an API-backed adapter implementing:
  - `getSettings()` -> `GET /api/v1/freebies/settings`
  - `saveSettings(input)` -> `PUT /api/v1/freebies/settings`
  - `getRewardProducts(freebiesCategoryId)` -> `GET /api/v1/freebies/products`
- Keep `freebies-selection-storage.ts` synced with server cart state if freebie selections are persisted server-side.
- Update `frontend/src/routes/checkout.tsx` inside `onSubmit` to pass `freebie_variant_id: previewFreeGift?.variantId ?? null` **only after** backend validation is live.

### Relevant Frontend Files Created / Modified

**Core Layer (`frontend/src/lib/freebies/`)**
- `freebies-types.ts` — Shared TypeScript interfaces & constants
- `freebies-filter.ts` — Shared storefront exclusion utility (prefers ID/slug over name)
- `freebies-service.ts` — Development-only mock service + `FreebiesServiceAdapter` interface
- `freebies-selection-storage.ts` — LocalStorage persistence & cross-tab sync for selected gift
- `freebies-eligibility.ts` — Pure Buy 2, Get 1 Free eligibility engine
- `use-freebies-settings.ts` — React Query hooks for settings & reward products
- `use-freebie-selection.ts` — Selection state hook
- `use-freebie-eligibility.ts` — Reactive cart reconciliation & auto-removal hook
- `index.ts` — Barrel export

**Admin UI**
- `frontend/src/routes/admin.freebies.tsx` — `/admin/freebies` page
- `frontend/src/components/admin/freebies/freebies-settings.tsx` — Toggle, eligible category selector, read-only rules, save states
- `frontend/src/components/admin/freebies/freebies-offer-preview.tsx` — Live preview card
- `frontend/src/components/admin/freebies/freebies-product-list.tsx` — Freebies category product grid with `Manage Products` link
- `frontend/src/components/admin/admin-sidebar.tsx` — Added `Freebies` nav link below `Coupons`
- `frontend/src/routes/admin.products.index.tsx` — Added `?category=` search param support

**Customer Cart, Checkout & Storefront**
- `frontend/src/components/freebies/freebie-celebration.tsx` — Subtle pastel sparkle burst
- `frontend/src/components/freebies/freebie-progress-card.tsx` — State 2 (1/2) progress card
- `frontend/src/components/freebies/freebie-unlocked-card.tsx` — State 3 (2/2) unlock card + once-per-unlock animation
- `frontend/src/components/freebies/freebie-product-card.tsx` — Reward product card with size & stock validation
- `frontend/src/components/freebies/freebie-selection-modal.tsx` — Centered desktop modal / mobile bottom sheet
- `frontend/src/components/freebies/freebie-cart-item.tsx` — Dedicated FREE gift cart item card
- `frontend/src/components/freebies/freebie-cart-banner.tsx` — State orchestrator + flying thumbnail transition
- `frontend/src/components/freebies/index.ts` — Barrel export
- `frontend/src/routes/cart.tsx` — Integrated banner, free gift cart item, and `Free gift: FREE` summary row
- `frontend/src/routes/checkout.tsx` — Read-only free gift summary display (isolated from `/orders/` payload)
- `frontend/src/lib/products-api.ts` — Shared storefront exclusion on `fetchProducts` / `fetchFeaturedProducts`
- `frontend/src/routes/shop.tsx` — Excluded Freebies from category dropdown & results
- `frontend/src/routes/index.tsx` — Excluded Freebies from homepage tiles & featured sections
- `frontend/src/routes/products.$slug.tsx` — Blocked direct purchase of Freebies products & filtered related products
- `frontend/src/components/product-card.tsx` — Defense-in-depth guard on add-to-cart / wishlist actions
