import type { CartItem } from "@/lib/cart";
import { isFreebiesProduct, normalizeCategoryToken } from "./freebies-filter.ts";
import {
  ALLOW_DUPLICATE_FREEBIES,
  FREEBIES_REQUIRED_QUANTITY,
  FREEBIES_REWARD_QUANTITY,
  type FreebieEligibilityResult,
  type FreebiesSettings,
  type SelectedFreebie,
} from "./freebies-types.ts";

export interface CartCategoryLookupItem {
  slug: string;
  category?: string | null;
  category_slug?: string | null;
  category_id?: string | null;
}

/**
 * Pure, centralized calculation for the client-confirmed Freebies offer:
 * Customers earn 1 free product for every 2 eligible paid products, with NO maximum limit per order.
 *
 * Examples:
 * - Buy 1 -> 0 free
 * - Buy 2 -> 1 free
 * - Buy 3 -> 1 free
 * - Buy 4 -> 2 free
 * - Buy 6 -> 3 free
 * - Buy 10 -> 5 free
 */
export function calculateAllowedFreebies(
  eligibleQuantity: number,
  requiredQuantity: number = FREEBIES_REQUIRED_QUANTITY,
  rewardQuantity: number = FREEBIES_REWARD_QUANTITY,
): number {
  const safeEligible = Number.isFinite(eligibleQuantity) && eligibleQuantity > 0 ? Math.floor(eligibleQuantity) : 0;
  const safeRequired = requiredQuantity > 0 ? Math.floor(requiredQuantity) : FREEBIES_REQUIRED_QUANTITY;
  const safeReward = rewardQuantity > 0 ? Math.floor(rewardQuantity) : FREEBIES_REWARD_QUANTITY;
  return Math.floor(safeEligible / safeRequired) * safeReward;
}

/**
 * Returns the remaining selectable stock for a specific variant after accounting
 * for already-selected freebie gift slots (optionally excluding a slot being replaced).
 */
export function getVariantRemainingStock(
  variantId: string,
  totalVariantStock: number,
  selectedGifts: SelectedFreebie[],
  excludingGiftId?: string | null,
): number {
  const safeTotal = Number.isFinite(totalVariantStock) && totalVariantStock > 0 ? Math.floor(totalVariantStock) : 0;
  const alreadyClaimed = selectedGifts.reduce((sum, gift) => {
    if (excludingGiftId && gift.id === excludingGiftId) return sum;
    if (gift.variantId === variantId) return sum + (gift.quantity || 1);
    return sum;
  }, 0);
  return Math.max(0, safeTotal - alreadyClaimed);
}

/**
 * Preserves the earliest selected valid gifts and removes the most recently
 * selected excess gifts whenever `allowedFreebies` decreases.
 */
export function pruneExcessFreebies(
  selectedGifts: SelectedFreebie[],
  allowedFreebies: number,
): { retained: SelectedFreebie[]; removed: SelectedFreebie[] } {
  const safeAllowed = Number.isFinite(allowedFreebies) && allowedFreebies > 0 ? Math.floor(allowedFreebies) : 0;
  if (safeAllowed === 0) {
    return { retained: [], removed: [...selectedGifts] };
  }

  // Sort by selection timestamp ascending so earliest gifts are preserved
  const indexed = selectedGifts.map((gift, index) => ({
    gift,
    index,
    ts: Date.parse(gift.selectedAt) || 0,
  }));
  indexed.sort((a, b) => (a.ts === b.ts ? a.index - b.index : a.ts - b.ts));

  const retained: SelectedFreebie[] = [];
  const removed: SelectedFreebie[] = [];
  let usedQty = 0;

  for (const entry of indexed) {
    const qty = entry.gift.quantity > 0 ? entry.gift.quantity : 1;
    if (usedQty + qty <= safeAllowed) {
      retained.push(entry.gift);
      usedQty += qty;
    } else {
      removed.push(entry.gift);
    }
  }

  return { retained, removed };
}

/**
 * Pure, framework-agnostic eligibility calculator for the dynamic "Buy 2, Get 1 Free" offer.
 *
 * Rules:
 * - Only paid products in the configured eligible category count.
 * - Excludes free/zero-price items, Freebies category items, unrelated categories, and invalid quantities.
 * - Customers earn 1 free product per qualifying pair (2 eligible products) with no order cap.
 */
export function calculateFreebieEligibility(params: {
  cartItems: CartItem[];
  catalogProducts: CartCategoryLookupItem[];
  settings: FreebiesSettings | null | undefined;
  selectedGifts: SelectedFreebie[];
}): FreebieEligibilityResult {
  const { cartItems, catalogProducts, settings, selectedGifts } = params;

  const eligibleCategorySlug = settings?.eligibleCategorySlug ?? "";
  const eligibleCategoryName = settings?.eligibleCategoryName || "Eligible Category";
  const allowDuplicateFreebies = settings?.allowDuplicateFreebies ?? ALLOW_DUPLICATE_FREEBIES;
  const targetSlugToken = normalizeCategoryToken(eligibleCategorySlug);
  const targetCategoryId = settings?.eligibleCategoryId ?? null;
  const rewardCategoryId = settings?.rewardCategoryId ?? null;

  if (!settings || !settings.enabled || (!targetSlugToken && !targetCategoryId)) {
    return {
      status: "hidden",
      isEnabled: false,
      eligibleQuantity: 0,
      requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
      rewardQuantity: FREEBIES_REWARD_QUANTITY,
      allowedFreebies: 0,
      selectedFreebiesQuantity: 0,
      remainingFreebies: 0,
      remainderTowardNext: 0,
      neededForNextGift: FREEBIES_REQUIRED_QUANTITY,
      progressPercent: 0,
      eligibleCategorySlug,
      eligibleCategoryName,
      allowDuplicateFreebies,
      selectedGifts: [],
    };
  }

  const productBySlug = new Map<string, CartCategoryLookupItem>();
  for (const prod of catalogProducts) {
    if (prod.slug) {
      productBySlug.set(prod.slug.toLowerCase(), prod);
    }
  }

  let eligibleQuantity = 0;

  for (const item of cartItems) {
    const qty = Number.isFinite(item.qty) && item.qty > 0 ? Math.floor(item.qty) : 0;
    if (qty === 0) continue;

    // Exclude free/zero-price items and anything from the Freebies reward category
    if (!Number.isFinite(item.price) || item.price <= 0) continue;

    const matched = productBySlug.get(item.slug.toLowerCase());
    if (matched && isFreebiesProduct(matched, rewardCategoryId)) {
      continue;
    }

    const itemCategoryToken = normalizeCategoryToken(
      matched?.category_slug ?? matched?.category ?? undefined,
    );
    const matchesById =
      Boolean(targetCategoryId) &&
      Boolean(matched?.category_id) &&
      matched?.category_id === targetCategoryId;
    const matchesBySlug = Boolean(targetSlugToken) && itemCategoryToken === targetSlugToken;

    if (matchesById || matchesBySlug) {
      eligibleQuantity += qty;
    }
  }

  const allowedFreebies = calculateAllowedFreebies(
    eligibleQuantity,
    FREEBIES_REQUIRED_QUANTITY,
    FREEBIES_REWARD_QUANTITY,
  );
  const { retained: effectiveGifts } = pruneExcessFreebies(selectedGifts, allowedFreebies);
  const selectedFreebiesQuantity = effectiveGifts.reduce(
    (sum, gift) => sum + (gift.quantity > 0 ? gift.quantity : 1),
    0,
  );
  const remainingFreebies = Math.max(0, allowedFreebies - selectedFreebiesQuantity);
  const remainderTowardNext = eligibleQuantity % FREEBIES_REQUIRED_QUANTITY;
  const neededForNextGift =
    remainderTowardNext === 0 ? FREEBIES_REQUIRED_QUANTITY : FREEBIES_REQUIRED_QUANTITY - remainderTowardNext;
  const progressPercent =
    eligibleQuantity === 0
      ? 0
      : remainderTowardNext === 0
        ? 100
        : Math.round((remainderTowardNext / FREEBIES_REQUIRED_QUANTITY) * 100);

  if (eligibleQuantity === 0) {
    return {
      status: "hidden",
      isEnabled: true,
      eligibleQuantity: 0,
      requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
      rewardQuantity: FREEBIES_REWARD_QUANTITY,
      allowedFreebies: 0,
      selectedFreebiesQuantity: 0,
      remainingFreebies: 0,
      remainderTowardNext: 0,
      neededForNextGift: FREEBIES_REQUIRED_QUANTITY,
      progressPercent: 0,
      eligibleCategorySlug,
      eligibleCategoryName,
      allowDuplicateFreebies,
      selectedGifts: [],
    };
  }

  if (allowedFreebies === 0) {
    return {
      status: "progress",
      isEnabled: true,
      eligibleQuantity,
      requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
      rewardQuantity: FREEBIES_REWARD_QUANTITY,
      allowedFreebies: 0,
      selectedFreebiesQuantity: 0,
      remainingFreebies: 0,
      remainderTowardNext,
      neededForNextGift,
      progressPercent,
      eligibleCategorySlug,
      eligibleCategoryName,
      allowDuplicateFreebies,
      selectedGifts: [],
    };
  }

  return {
    status: remainingFreebies === 0 ? "claimed" : "unlocked",
    isEnabled: true,
    eligibleQuantity,
    requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
    rewardQuantity: FREEBIES_REWARD_QUANTITY,
    allowedFreebies,
    selectedFreebiesQuantity,
    remainingFreebies,
    remainderTowardNext,
    neededForNextGift,
    progressPercent,
    eligibleCategorySlug,
    eligibleCategoryName,
    allowDuplicateFreebies,
    selectedGifts: effectiveGifts,
  };
}
