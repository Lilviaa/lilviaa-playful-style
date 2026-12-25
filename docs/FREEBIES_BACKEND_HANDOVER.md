# Freebies (Buy 2, Get 1 Free — Unlimited Pairs) — Backend Handover Guide

This document specifies every backend requirement, data structure, validation rule, API contract, and frontend integration point needed to connect the **Freebies – Buy 2, Get 1 Free** frontend implementation (updated for **Phase 19**) to production APIs.

> **Status:** Frontend implementation is complete using a development-only mock adapter. **Mock data and frontend-only offer activation are disabled in production builds** (`import.meta.env.PROD` unless `VITE_ENABLE_FREEBIES_MOCK=true` is explicitly set). No backend files, database schemas, API routes, or Razorpay integrations were modified in this branch (`dev`).

---

## 1. Confirmed Business Rule (Phase 19)

Customers receive **1 free product for every 2 eligible paid products purchased**, with **no maximum freebie limit per order**:

```ts
const eligibleQuantity = sum of all paid product quantities belonging to the eligible category;
const allowedFreebies = Math.floor(eligibleQuantity / requiredQuantity) * rewardQuantity;
const remainingFreebies = Math.max(0, allowedFreebies - selectedFreebiesQuantity);
```

- `requiredQuantity = 2` (fixed)
- `rewardQuantity = 1` per qualifying pair (fixed)
- Examples:
  - Buy 1 → **0** free products
  - Buy 2 → **1** free product
  - Buy 3 → **1** free product (progress `1/2` toward next)
  - Buy 4 → **2** free products
  - Buy 5 → **2** free products (progress `1/2` toward next)
  - Buy 6 → **3** free products
  - Buy 8 → **4** free products
  - Buy 10 → **5** free products
- Only paid products in `eligible_category_id` count.
- **Exclude:** free products (`₹0` / `is_freebie = true`), Freebies category products, unrelated categories, removed items, and invalid quantities.
- Customers may checkout without claiming all (or any) unlocked freebies.
- Duplicate gift selection (choosing the same Freebies product/variant more than once when stock permits) is controlled by `allow_duplicate_freebies` (currently `true` in frontend config; pending final client confirmation).

---

## 2. Freebies Settings Data Structure

Recommended table: `freebies_settings` (singleton row or active config record).

| Field | Type | Constraints / Default | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | Settings record ID |
| `enabled` | `BOOLEAN` | NOT NULL DEFAULT `false` | Enables/disables the offer |
| `eligible_category_id` | `UUID` | FK -> `categories.id`, nullable when disabled | Single eligible category ID |
| `required_quantity` | `INTEGER` | NOT NULL DEFAULT `2`, CHECK `= 2` | Eligible units required per qualifying pair |
| `reward_category_id` | `UUID` | FK -> `categories.id`, NOT NULL | Fixed default `Freebies` category ID |
| `reward_quantity` | `INTEGER` | NOT NULL DEFAULT `1`, CHECK `= 1` | Free products unlocked **per qualifying pair** |
| `allow_duplicate_freebies` | `BOOLEAN` | NOT NULL DEFAULT `true` | Optional toggle if client restricts duplicate gift picks |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | Last modification timestamp |
| `updated_by` | `UUID` | FK -> `users.id`, nullable | Admin/owner who saved settings |

---

## 3. Eligible & Default Freebies Category Identification

- Only **one** regular product category can be selected as eligible at a time.
- The backend **must reject** setting `eligible_category_id = reward_category_id`.
- Canonical `Freebies` category:
  - Contains both **cotton shirts** and **dhotis** in the same category (no separate reward categories).
  - Identified primarily by stable category `id`, then normalized `slug === "freebies"` (name fallback only if slug is missing).
  - Recommended: add `is_reward_only = true` to avoid relying solely on slug strings and block deletion/renaming while referenced by `freebies_settings`.

---

## 4. Fetching Available Free Products

- Regular storefront endpoints (`GET /api/v1/products`, `GET /api/v1/products/featured`) must **exclude** Freebies products **before** pagination/limits.
- Dedicated endpoint: **`GET /api/v1/freebies/products`**
  - Returns **only `published`** products belonging to `reward_category_id`.
  - **Draft and archived products must never be exposed** to customers (keep them visible in `GET /api/v1/admin/products`).
  - Include variant details (`id`, `size`, `sku`, `stock`, `reserved_stock`, `available_stock`, `price_override`), images, and original `price` / `compareAt` for strikethrough display.

---

## 5. Multiple Free Product Selections & Variant Stock Validation

Customers may claim **multiple independent gift slots** (e.g., Buy 4 Ethnic Shirts → Gift 1: Cotton Shirt `2-3 Years`, Gift 2: Dhoti `3-4 Years`).

Validate server-side on both cart update/validation and order creation:

1. Compute `allowed_freebies = floor(eligible_quantity / required_quantity) * reward_quantity`.
2. Ensure `sum(selected_freebies.quantity) <= allowed_freebies`.
3. For **every** selected gift entry:
   - `product.status === 'published'`
   - `product.category_id === settings.reward_category_id`
   - `product_variant` belongs to `product`
   - If `allow_duplicate_freebies === false`, ensure no product appears more than once.
4. Aggregate requested quantities **per `variant_id`** across all selected freebie slots and verify:
   ```text
   requested_qty_for_variant <= (variant.stock - variant.reserved_stock)
   ```
   Reject with HTTP `400` / `409` if combined selections exceed available stock.

---

## 6. Multiple `₹0` Order Items & Order Payload

Recommended extension for `POST /api/v1/orders/`:

```json
{
  "freebie_items": [
    { "product_variant_id": "uuid-cotton-shirt-2-3y", "quantity": 1 },
    { "product_variant_id": "uuid-dhoti-3-4y", "quantity": 1 }
  ]
}
```

- **Do not** accept client-supplied `unit_price: 0` inside regular `items[]`.
- Always validate `freebie_items[]` independently and insert each valid entry into `order_items` with:
  - `unit_price = 0`
  - `line_total = 0`
  - `is_freebie = true`
  - `quantity = 1` (or aggregated validated quantity per variant)
- Reject any regular `items[]` entry belonging to the Freebies category (`403` / `400`).

---

## 7. Automatic Excess Reward Removal (FIFO Policy)

When eligible cart quantity decreases, the offer is disabled, the eligible category changes, or stock drops below total claimed quantity:

- Recompute `allowed_freebies`.
- **Preserve the earliest selected valid gifts** and **remove the most recently selected excess gifts first**.
- Never convert a removed free gift into a paid item.
- Return structured removal details so the frontend displays:
  > `"Your free gifts have been updated based on your cart."`

Examples:
- 4 eligible + 2 gifts → qty reduced to 3 → `allowed_freebies = 1` → keep Gift 1, remove Gift 2.
- 6 eligible + 3 gifts → qty reduced to 2 → `allowed_freebies = 1` → keep Gift 1, remove Gifts 2 & 3.
- 2 eligible + 1 gift → qty reduced to 1 → `allowed_freebies = 0` → remove Gift 1.

---

## 8. Inventory Deduction & Payment Amount Validation

- Reserve and deduct inventory atomically for **every** validated freebie variant inside the same order creation & payment confirmation transaction used for regular items.
- Release reserved stock for freebie variants on payment failure or order cancellation.
- Recompute `subtotal`, coupon `discount`, `taxable_amount`, `shipping`, `gst`, and `total` strictly on the server **excluding** all `₹0` freebie items from payable totals.
- Verify Razorpay `amount` matches the server-computed payable total in paise. Do not modify existing Razorpay signature verification.

---

## 9. Direct Purchase & Storefront Restrictions

- **`POST /api/v1/cart`**: Reject adding any Freebies variant as a paid cart item (`403` / `400`).
- **`GET /api/v1/products`**: Exclude Freebies products before pagination (`range(offset, offset + limit - 1)`); return `[]` if `category=freebies`.
- **`GET /api/v1/products/featured`**: Exclude Freebies products before `.limit(8)`.
- **`GET /api/v1/categories`**: Exclude Freebies from public storefront list (or include `is_reward_only: true` and support `?include_reward=true` for admin).
- **`GET /api/v1/products/{slug}`**: Return `404` for non-admin requests to a Freebies product slug (admins still need access for editing/preview).
- **`GET /api/v1/cart`**: Include `category_id` and `category_slug` on `product_variants.products` so cart eligibility avoids a secondary catalog fetch.

---

## 10. Suggested API Request & Response Examples

### A. Get Freebies Settings
`GET /api/v1/freebies/settings`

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
  "allow_duplicate_freebies": true,
  "updated_at": "2026-12-25T09:34:00Z"
}
```

### B. Update Freebies Settings (Admin / Owner only)
`PUT /api/v1/freebies/settings`

```json
{
  "enabled": true,
  "eligible_category_id": "2c8b2c4e-8f1d-4d6f-9c2a-7e3f5b1a8c90"
}
```

### C. Get Available Published Freebie Products
`GET /api/v1/freebies/products`

Returns `PublicProductResponse[]` filtered strictly to `status = 'published'` and `category_id = reward_category_id`.

### D. Validate Multi-Freebie Cart Eligibility
`POST /api/v1/freebies/validate`

Request:
```json
{
  "items": [
    { "product_variant_id": "uuid-ethnic-shirt", "quantity": 4 }
  ],
  "freebie_items": [
    { "id": "gift-1", "product_variant_id": "uuid-cotton-shirt-2-3y", "quantity": 1 },
    { "id": "gift-2", "product_variant_id": "uuid-dhoti-3-4y", "quantity": 1 }
  ]
}
```

Response `200 OK`:
```json
{
  "eligible_quantity": 4,
  "allowed_freebies": 2,
  "selected_freebies_quantity": 2,
  "remaining_freebies": 0,
  "valid_freebie_items": [
    { "id": "gift-1", "product_variant_id": "uuid-cotton-shirt-2-3y", "quantity": 1, "unit_price": 0 },
    { "id": "gift-2", "product_variant_id": "uuid-dhoti-3-4y", "quantity": 1, "unit_price": 0 }
  ],
  "removed_freebie_items": [],
  "message": null
}
```

---

## 11. Frontend Integration Points

- Replace `mockFreebiesAdapter` in **`frontend/src/lib/freebies/freebies-service.ts`** with an API-backed adapter implementing `getSettings`, `saveSettings`, and `getRewardProducts`.
- Once backend order validation is live, pass `freebie_items` inside `frontend/src/routes/checkout.tsx` (`onSubmit`) mapped from `freebieEligibility.selectedGifts`.
- Keep `ALLOW_DUPLICATE_FREEBIES` inside `frontend/src/lib/freebies/freebies-types.ts` aligned with the backend setting.

### Key Frontend Files (Updated in Phase 19)
- `frontend/src/lib/freebies/freebies-types.ts` — `SelectedFreebie`, `ALLOW_DUPLICATE_FREEBIES`, multi-gift `FreebieEligibilityResult`
- `frontend/src/lib/freebies/freebies-selection-storage.ts` — Multi-gift array persistence (`v2`) + v1 migration
- `frontend/src/lib/freebies/freebies-eligibility.ts` — `calculateAllowedFreebies`, `getVariantRemainingStock`, `pruneExcessFreebies`, `calculateFreebieEligibility`
- `frontend/src/lib/freebies/use-freebie-selection.ts` — Synchronous ref-guarded multi-gift add/replace/remove
- `frontend/src/lib/freebies/use-freebie-eligibility.ts` — Automatic FIFO excess pruning & repeated-variant stock reconciliation
- `frontend/src/components/admin/freebies/freebies-settings.tsx` — Updated helper text for per-pair reward qty
- `frontend/src/components/admin/freebies/freebies-offer-preview.tsx` — Dynamic copy + tier pills (`Buy 2 → 1`, `Buy 4 → 2`, `Buy 6 → 3`)
- `frontend/src/components/freebies/freebie-inline-selector.tsx` — Automatic inline desktop grid (`View All`) & mobile horizontal carousel
- `frontend/src/components/freebies/freebie-size-sheet.tsx` — Mobile Vaul bottom sheet for size selection
- `frontend/src/components/freebies/freebie-cart-banner.tsx` — Orchestrates States A/B/C/D+, incremental unlock celebrations, claimed cards, and flying thumbnail animation
- `frontend/src/components/freebies/freebie-cart-item.tsx` — Multi-gift card (`Free Gift 1`, `Free Gift 2`, independent size/replace/remove)
- `frontend/src/components/freebies/freebie-product-card.tsx` — Repeated-variant stock awareness & compact mobile mode
- `frontend/src/components/freebies/freebie-unlocked-card.tsx` — Dynamic counter, next-gift progress bar, and unlock messages
- `frontend/src/components/freebies/freebie-progress-card.tsx` — State A (`1/2`) progress card
- `frontend/src/routes/cart.tsx` — Inline Freebies below paid items & before Clear cart; `Free gifts (N) FREE` summary row
- `frontend/src/routes/checkout.tsx` — Read-only multi-gift display in Order Summary (isolated from `/orders/` payload)
