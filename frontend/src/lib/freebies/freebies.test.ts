import assert from "node:assert/strict";
import {
  isFreebiesCategory,
  isFreebiesProduct,
  filterOutFreebiesCategories,
  filterOutFreebiesProducts,
  filterOnlyFreebiesProducts,
} from "./freebies-filter.ts";
import { calculateFreebieEligibility } from "./freebies-eligibility.ts";
import type { FreebiesSettings, FreebieSelectedGift } from "./freebies-types.ts";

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
  updatedAt: "2026-12-25T00:00:00.000Z",
  source: "mock",
};

const catalog = [
  { slug: "shirt-a", category: "ethnic-shirt", category_id: "cat-ethnic" },
  { slug: "shirt-b", category: "ethnic-shirt", category_id: "cat-ethnic" },
  { slug: "dhoti-a", category: "adult-dhoti", category_id: "cat-dhoti" },
  { slug: "honey-heart", category: "freebies", category_id: "cat-freebies" },
];

const gift: FreebieSelectedGift = {
  productId: "p-free-1",
  slug: "honey-heart",
  name: "Honey Heart",
  size: "6m-12m",
  variantId: "v-free-1",
  image: "/test.jpg",
  originalPrice: 499,
  categorySlug: "freebies",
  maxQty: 1,
  selectedAt: "2026-12-25T00:00:00.000Z",
};

const mkItem = (slug: string, qty: number, price = 499) => ({
  slug,
  name: slug,
  price,
  image: "",
  size: "6m-12m",
  qty,
  max_qty: 10,
  variant_id: `v-${slug}`,
});

// 1. Category & product filtering tests
assert.equal(isFreebiesCategory({ id: "cat-freebies", slug: "freebies", name: "Freebies" }), true);
assert.equal(isFreebiesCategory({ id: "cat-freebies", slug: "custom-slug", name: "Gifts" }, "cat-freebies"), true);
assert.equal(isFreebiesCategory({ id: "cat-ethnic", slug: "ethnic-shirt", name: "Ethnic Shirt" }), false);
assert.equal(isFreebiesProduct({ category: "FREEBIES" }), true);
assert.equal(isFreebiesProduct({ category_slug: "freebies" }), true);
assert.equal(isFreebiesProduct({ category_id: "cat-freebies", category: "other" }, "cat-freebies"), true);
assert.equal(isFreebiesProduct({ category: "ethnic-shirt" }), false);

const categories = [
  { id: "cat-ethnic", slug: "ethnic-shirt", name: "Ethnic Shirt" },
  { id: "cat-freebies", slug: "freebies", name: "Freebies" },
];
assert.equal(filterOutFreebiesCategories(categories, "cat-freebies").length, 1);
assert.equal(filterOutFreebiesProducts(catalog, "cat-freebies").length, 3);
assert.equal(filterOnlyFreebiesProducts(catalog, "cat-freebies").length, 1);

// 2. Eligibility tests
// 0 eligible -> hidden
assert.equal(
  calculateFreebieEligibility({ cartItems: [], catalogProducts: catalog, settings, selectedGift: null }).status,
  "hidden",
);
// 1 unrelated -> hidden
assert.equal(
  calculateFreebieEligibility({ cartItems: [mkItem("dhoti-a", 2)], catalogProducts: catalog, settings, selectedGift: null }).status,
  "hidden",
);
// 1 eligible -> progress (50%)
const prog1 = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 1)],
  catalogProducts: catalog,
  settings,
  selectedGift: null,
});
assert.equal(prog1.status, "progress");
assert.equal(prog1.progressPercent, 50);
assert.equal(prog1.remainingCount, 1);

// 1 eligible + 1 unrelated -> progress
assert.equal(
  calculateFreebieEligibility({
    cartItems: [mkItem("shirt-a", 1), mkItem("dhoti-a", 1)],
    catalogProducts: catalog,
    settings,
    selectedGift: null,
  }).status,
  "progress",
);

// 2 same eligible -> unlocked
assert.equal(
  calculateFreebieEligibility({
    cartItems: [mkItem("shirt-a", 2)],
    catalogProducts: catalog,
    settings,
    selectedGift: null,
  }).status,
  "unlocked",
);

// 2 different eligible -> unlocked
assert.equal(
  calculateFreebieEligibility({
    cartItems: [mkItem("shirt-a", 1), mkItem("shirt-b", 1)],
    catalogProducts: catalog,
    settings,
    selectedGift: null,
  }).status,
  "unlocked",
);

// 3 eligible + 2 unrelated -> unlocked (still max 1 freebie)
const over = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 2), mkItem("shirt-b", 1), mkItem("dhoti-a", 2)],
  catalogProducts: catalog,
  settings,
  selectedGift: null,
});
assert.equal(over.status, "unlocked");
assert.equal(over.eligibleCount, 3);
assert.equal(over.progressPercent, 100);

// 2 eligible + claimed gift -> claimed
assert.equal(
  calculateFreebieEligibility({
    cartItems: [mkItem("shirt-a", 2)],
    catalogProducts: catalog,
    settings,
    selectedGift: gift,
  }).status,
  "claimed",
);

// Free product does NOT count toward eligibility
assert.equal(
  calculateFreebieEligibility({
    cartItems: [mkItem("shirt-a", 1), mkItem("honey-heart", 2, 0)],
    catalogProducts: catalog,
    settings,
    selectedGift: null,
  }).status,
  "progress",
);

// Drop from 2 to 1 with gift -> progress and selectedGift null
const dropped = calculateFreebieEligibility({
  cartItems: [mkItem("shirt-a", 1)],
  catalogProducts: catalog,
  settings,
  selectedGift: gift,
});
assert.equal(dropped.status, "progress");
assert.equal(dropped.selectedGift, null);

// Disabled offer -> hidden
assert.equal(
  calculateFreebieEligibility({
    cartItems: [mkItem("shirt-a", 3)],
    catalogProducts: catalog,
    settings: { ...settings, enabled: false },
    selectedGift: gift,
  }).status,
  "hidden",
);

console.log("All Freebies eligibility and filter assertions passed!");
