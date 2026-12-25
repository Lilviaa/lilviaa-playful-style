import assert from "node:assert/strict";
import {
  isFreebiesCategory,
  isFreebiesProduct,
  filterOutFreebiesCategories,
  filterOutFreebiesProducts,
  filterOnlyFreebiesProducts,
} from "./freebies-filter.ts";
import {
  calculateAllowedFreebies,
  calculateFreebieEligibility,
  getVariantRemainingStock,
  pruneExcessFreebies,
} from "./freebies-eligibility.ts";
import type { FreebiesSettings, SelectedFreebie } from "./freebies-types.ts";

const settings: FreebiesSettings = {
  enabled: true,
  eligibleCategoryId: "cat-ethnic",
  eligibleCategorySlug: "ethnic-shirt",
  eligibleCategoryName: "Ethnic Shirt",
  requiredQuantity: 2,
  rewardCategoryId: "cat-freebies",
  rewardCategorySlug: "freebies",
  rewardCategoryName: "Freebies",
  rewardQuantity: 1,
  allowDuplicateFreebies: true,
  updatedAt: "2026-12-25T09:34:00.000Z",
  source: "mock",
};

const catalog = [
  { slug: "shirt-a", category: "ethnic-shirt", category_id: "cat-ethnic" },
  { slug: "shirt-b", category: "ethnic-shirt", category_id: "cat-ethnic" },
  { slug: "dhoti-a", category: "adult-dhoti", category_id: "cat-dhoti" },
  { slug: "cotton-freebie", category: "freebies", category_id: "cat-freebies" },
  { slug: "dhoti-freebie", category: "freebies", category_id: "cat-freebies" },
];

const mkGift = (
  id: string,
  variantId: string,
  size: string,
  selectedAt: string,
  productId = "p-free-1",
): SelectedFreebie => ({
  id,
  productId,
  slug: "cotton-freebie",
  name: "Cotton Shirt Freebie",
  variantId,
  size,
  image: "/test.jpg",
  quantity: 1,
  originalPrice: 499,
  finalPrice: 0,
  categorySlug: "freebies",
  isFreebie: true,
  maxQty: 5,
  selectedAt,
});

const mkItem = (slug: string, qty: number, price = 499) => ({
  slug,
  name: slug,
  price,
  image: "",
  size: "2-3y",
  qty,
  max_qty: 20,
  variant_id: `v-${slug}`,
});

// 1. Storefront filtering
assert.equal(isFreebiesCategory({ id: "cat-freebies", slug: "freebies", name: "Freebies" }), true);
assert.equal(
  isFreebiesCategory({ id: "cat-freebies", slug: "custom-slug", name: "Gifts" }, "cat-freebies"),
  true,
);
assert.equal(isFreebiesProduct({ category: "FREEBIES" }), true);
assert.equal(isFreebiesProduct({ category_slug: "freebies" }), true);
assert.equal(isFreebiesProduct({ category: "ethnic-shirt" }), false);
assert.equal(
  filterOutFreebiesCategories(
    [
      { id: "cat-ethnic", slug: "ethnic-shirt", name: "Ethnic Shirt" },
      { id: "cat-freebies", slug: "freebies", name: "Freebies" },
    ],
    "cat-freebies",
  ).length,
  1,
);
assert.equal(filterOutFreebiesProducts(catalog, "cat-freebies").length, 3);
assert.equal(filterOnlyFreebiesProducts(catalog, "cat-freebies").length, 2);

// 2. Dynamic allowedFreebies formula (NO maximum cap!)
assert.equal(calculateAllowedFreebies(0), 0);
assert.equal(calculateAllowedFreebies(1), 0);
assert.equal(calculateAllowedFreebies(2), 1);
assert.equal(calculateAllowedFreebies(3), 1);
assert.equal(calculateAllowedFreebies(4), 2);
assert.equal(calculateAllowedFreebies(5), 2);
assert.equal(calculateAllowedFreebies(6), 3);
assert.equal(calculateAllowedFreebies(8), 4);
assert.equal(calculateAllowedFreebies(10), 5);
assert.equal(calculateAllowedFreebies(-3), 0);

// 3. Eligibility states
// 0 eligible -> hidden
const s0 = calculateFreebieEligibility({ cartItems: [], catalogProducts: catalog, settings, selectedGifts: [] });
assert.equal(s0.status, "hidden");
assert.equal(s0.allowedFreebies, 0);

// 1 eligible -> progress (1/2)
const s1 = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 1)],
  catalogProducts: catalog,
  settings,
  selectedGifts: [],
});
assert.equal(s1.status, "progress");
assert.equal(s1.allowedFreebies, 0);
assert.equal(s1.neededForNextGift, 1);
assert.equal(s1.progressPercent, 50);

// 2 eligible -> 1 gift unlocked
const s2 = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 2)],
  catalogProducts: catalog,
  settings,
  selectedGifts: [],
});
assert.equal(s2.status, "unlocked");
assert.equal(s2.allowedFreebies, 1);
assert.equal(s2.remainingFreebies, 1);
assert.equal(s2.remainderTowardNext, 0);

// 3 eligible -> 1 gift unlocked, 1/2 toward next
const s3 = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 2), mkItem("shirt-b", 1)],
  catalogProducts: catalog,
  settings,
  selectedGifts: [],
});
assert.equal(s3.status, "unlocked");
assert.equal(s3.allowedFreebies, 1);
assert.equal(s3.remainderTowardNext, 1);
assert.equal(s3.neededForNextGift, 1);

// 4 eligible + 0 selected -> 2 gifts unlocked
const g1 = mkGift("g1", "vf-shirt-2-3y", "2-3y", "2026-12-25T10:00:00.000Z");
const g2 = mkGift("g2", "vf-dhoti-3-4y", "3-4y", "2026-12-25T10:01:00.000Z", "p-free-2");
const g3 = mkGift("g3", "vf-shirt-2-3y", "2-3y", "2026-12-25T10:02:00.000Z");

const s4_0 = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 4)],
  catalogProducts: catalog,
  settings,
  selectedGifts: [],
});
assert.equal(s4_0.allowedFreebies, 2);
assert.equal(s4_0.remainingFreebies, 2);

// 4 eligible + 1 selected -> still unlocked, 1 remaining
const s4_1 = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 4)],
  catalogProducts: catalog,
  settings,
  selectedGifts: [g1],
});
assert.equal(s4_1.status, "unlocked");
assert.equal(s4_1.selectedFreebiesQuantity, 1);
assert.equal(s4_1.remainingFreebies, 1);

// 4 eligible + 2 selected (different sizes/products) -> claimed
const s4_2 = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 2), mkItem("shirt-b", 2)],
  catalogProducts: catalog,
  settings,
  selectedGifts: [g1, g2],
});
assert.equal(s4_2.status, "claimed");
assert.equal(s4_2.selectedFreebiesQuantity, 2);
assert.equal(s4_2.remainingFreebies, 0);

// 6 eligible -> 3 gifts; 10 eligible -> 5 gifts
const s6 = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 6)],
  catalogProducts: catalog,
  settings,
  selectedGifts: [g1, g2, g3],
});
assert.equal(s6.allowedFreebies, 3);
assert.equal(s6.status, "claimed");

const s10 = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 7), mkItem("shirt-b", 3), mkItem("dhoti-a", 5)],
  catalogProducts: catalog,
  settings,
  selectedGifts: [],
});
assert.equal(s10.eligibleQuantity, 10);
assert.equal(s10.allowedFreebies, 5);
assert.equal(s10.remainingFreebies, 5);

// Mixed eligible + unrelated + free items
const mixed = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 1), mkItem("dhoti-a", 4), mkItem("cotton-freebie", 3, 0)],
  catalogProducts: catalog,
  settings,
  selectedGifts: [],
});
assert.equal(mixed.eligibleQuantity, 1);
assert.equal(mixed.allowedFreebies, 0);
assert.equal(mixed.status, "progress");

// 4. FIFO excess gift pruning
// 4 eligible (2 gifts) -> reduce to 3 (1 gift) -> preserves earliest g1, removes g2
const prune1 = pruneExcessFreebies([g1, g2], 1);
assert.deepEqual(prune1.retained.map((g) => g.id), ["g1"]);
assert.deepEqual(prune1.removed.map((g) => g.id), ["g2"]);

// 6 eligible (3 gifts) -> reduce to 2 (1 gift) -> preserves earliest g1, removes g2 & g3
const prune2 = pruneExcessFreebies([g3, g1, g2], 1);
assert.deepEqual(prune2.retained.map((g) => g.id), ["g1"]);
assert.equal(prune2.removed.length, 2);

// 2 eligible (1 gift) -> reduce to 1 (0 gifts) -> removes g1
const prune3 = pruneExcessFreebies([g1], 0);
assert.equal(prune3.retained.length, 0);
assert.equal(prune3.removed.length, 1);

// 5. Repeated-variant stock limitation helper
assert.equal(getVariantRemainingStock("vf-shirt-2-3y", 2, [g1]), 1);
assert.equal(getVariantRemainingStock("vf-shirt-2-3y", 2, [g1, g3]), 0);
// When replacing g3 itself, its own slot is freed
assert.equal(getVariantRemainingStock("vf-shirt-2-3y", 2, [g1, g3], "g3"), 1);

// 6. Offer disabled -> hidden & 0 allowed
const disabled = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 6)],
  catalogProducts: catalog,
  settings: { ...settings, enabled: false },
  selectedGifts: [g1, g2],
});
assert.equal(disabled.status, "hidden");
assert.equal(disabled.allowedFreebies, 0);
assert.equal(disabled.selectedGifts.length, 0);

console.log("All Phase 19 multi-freebie eligibility, FIFO pruning, stock, and filter tests passed!");
