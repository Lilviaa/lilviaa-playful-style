import type { CartItem } from "@/lib/cart";
import { isFreebiesProduct, normalizeCategoryToken } from "./freebies-filter.ts";
import {
  FREEBIES_REQUIRED_QUANTITY,
  type FreebieEligibilityResult,
  type FreebieSelectedGift,
  type FreebiesSettings,
} from "./freebies-types.ts";

export interface CartCategoryLookupItem {
  slug: string;
  category?: string | null;
  category_slug?: string | null;
  category_id?: string | null;
}

/**
 * Pure, framework-agnostic eligibility calculator for the "Buy 2, Get 1 Free" offer.
 * Isolated here so backend rules can later replace or mirror these checks seamlessly.
 *
 * Rules:
 * - Offer must be enabled and have an eligible category configured.
 * - Minimum eligible quantity is 2.
 * - Maximum free products per order is 1.
 * - Two quantities of the same eligible product qualify.
 * - Two different eligible products qualify.
 * - Unrelated categories do not count.
 * - Freebies products never count toward eligibility.
 */
export function calculateFreebieEligibility(params: {
  cartItems: CartItem[];
  catalogProducts: CartCategoryLookupItem[];
  settings: FreebiesSettings | null | undefined;
  selectedGift: FreebieSelectedGift | null;
}): FreebieEligibilityResult {
  const { cartItems, catalogProducts, settings, selectedGift } = params;

  const eligibleCategorySlug = settings?.eligibleCategorySlug ?? "";
  const eligibleCategoryName = settings?.eligibleCategoryName || "Eligible Category";
  const targetSlugToken = normalizeCategoryToken(eligibleCategorySlug);
  const targetCategoryId = settings?.eligibleCategoryId ?? null;
  const rewardCategoryId = settings?.rewardCategoryId ?? null;

  if (!settings || !settings.enabled || (!targetSlugToken && !targetCategoryId)) {
    return {
      status: "hidden",
      isEnabled: false,
      eligibleCount: 0,
      requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
      remainingCount: FREEBIES_REQUIRED_QUANTITY,
      progressPercent: 0,
      eligibleCategorySlug,
      eligibleCategoryName,
      selectedGift: null,
    };
  }

  const productBySlug = new Map<string, CartCategoryLookupItem>();
  for (const prod of catalogProducts) {
    if (prod.slug) {
      productBySlug.set(prod.slug.toLowerCase(), prod);
    }
  }

  let eligibleCount = 0;

  for (const item of cartItems) {
    const qty = Number.isFinite(item.qty) && item.qty > 0 ? Math.floor(item.qty) : 0;
    if (qty === 0) continue;

    // Never count free/zero-price reward items or products belonging to the Freebies category
    if (item.price === 0) continue;

    const matched = productBySlug.get(item.slug.toLowerCase());
    if (matched && isFreebiesProduct(matched, rewardCategoryId)) {
      continue;
    }

    const itemCategoryToken = normalizeCategoryToken(
      matched?.category_slug ?? matched?.category ?? undefined,
    );
    const matchesById =
      Boolean(targetCategoryId) && Boolean(matched?.category_id) && matched?.category_id === targetCategoryId;
    const matchesBySlug = Boolean(targetSlugToken) && itemCategoryToken === targetSlugToken;

    if (matchesById || matchesBySlug) {
      eligibleCount += qty;
    }
  }

  const remainingCount = Math.max(0, FREEBIES_REQUIRED_QUANTITY - eligibleCount);
  const progressPercent = Math.min(100, Math.round((eligibleCount / FREEBIES_REQUIRED_QUANTITY) * 100));

  if (eligibleCount === 0) {
    return {
      status: "hidden",
      isEnabled: true,
      eligibleCount: 0,
      requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
      remainingCount: FREEBIES_REQUIRED_QUANTITY,
      progressPercent: 0,
      eligibleCategorySlug,
      eligibleCategoryName,
      selectedGift: null,
    };
  }

  if (eligibleCount < FREEBIES_REQUIRED_QUANTITY) {
    return {
      status: "progress",
      isEnabled: true,
      eligibleCount,
      requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
      remainingCount,
      progressPercent,
      eligibleCategorySlug,
      eligibleCategoryName,
      selectedGift: null,
    };
  }

  return {
    status: selectedGift ? "claimed" : "unlocked",
    isEnabled: true,
    eligibleCount,
    requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
    remainingCount: 0,
    progressPercent: 100,
    eligibleCategorySlug,
    eligibleCategoryName,
    selectedGift,
  };
}
