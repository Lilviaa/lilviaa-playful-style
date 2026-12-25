export const FREEBIES_REQUIRED_QUANTITY = 2 as const;
export const FREEBIES_REWARD_QUANTITY = 1 as const;
export const DEFAULT_FREEBIES_CATEGORY_SLUG = "freebies" as const;
export const DEFAULT_FREEBIES_CATEGORY_NAME = "Freebies" as const;

/**
 * Configurable flag controlling whether shoppers may pick the same free product/variant
 * more than once when sufficient stock is available.
 * Keep configurable pending final client confirmation on duplicate gift selections.
 */
export const ALLOW_DUPLICATE_FREEBIES = true;

export type FreebiesDataSource = "mock" | "api";

export interface FreebiesSettings {
  enabled: boolean;
  eligibleCategoryId: string | null;
  eligibleCategorySlug: string;
  eligibleCategoryName: string;
  requiredQuantity: typeof FREEBIES_REQUIRED_QUANTITY;
  rewardCategoryId: string | null;
  rewardCategorySlug: typeof DEFAULT_FREEBIES_CATEGORY_SLUG;
  rewardCategoryName: string;
  rewardQuantity: typeof FREEBIES_REWARD_QUANTITY;
  allowDuplicateFreebies?: boolean;
  updatedAt: string;
  source: FreebiesDataSource;
}

/**
 * Represents a single claimed free gift slot (quantity is always 1 per entry so every
 * gift can hold its own independent product, variant, and size selection).
 */
export interface SelectedFreebie {
  id: string;
  productId: string;
  slug: string;
  name: string;
  variantId: string;
  size: string;
  image: string;
  quantity: 1;
  originalPrice: number;
  finalPrice: 0;
  categorySlug: string;
  isFreebie: true;
  maxQty: number;
  selectedAt: string;
}

export type FreebieSelectedGift = SelectedFreebie;

export type FreebieEligibilityStatus = "hidden" | "progress" | "unlocked" | "claimed";

export interface FreebieEligibilityResult {
  status: FreebieEligibilityStatus;
  isEnabled: boolean;
  eligibleQuantity: number;
  requiredQuantity: typeof FREEBIES_REQUIRED_QUANTITY;
  rewardQuantity: typeof FREEBIES_REWARD_QUANTITY;
  allowedFreebies: number;
  selectedFreebiesQuantity: number;
  remainingFreebies: number;
  /** Number of eligible items accumulated toward the NEXT qualifying pair (0 or 1). */
  remainderTowardNext: number;
  /** How many more eligible items are needed to unlock the next reward. */
  neededForNextGift: number;
  /** Progress percentage toward the next gift (0–100). */
  progressPercent: number;
  eligibleCategorySlug: string;
  eligibleCategoryName: string;
  allowDuplicateFreebies: boolean;
  selectedGifts: SelectedFreebie[];
}

export interface SaveFreebiesSettingsInput {
  enabled: boolean;
  eligibleCategoryId: string | null;
  eligibleCategorySlug: string;
  eligibleCategoryName: string;
  rewardCategoryId?: string | null;
  rewardCategoryName?: string;
}

export interface FreebiesRemovedNotice {
  reason:
    | "eligibility_lost"
    | "offer_disabled"
    | "category_changed"
    | "out_of_stock"
    | "invalid_selection";
  message: string;
}

export interface FreebieActionResult {
  ok: boolean;
  reason?:
    | "limit_reached"
    | "out_of_stock"
    | "duplicate_not_allowed"
    | "invalid_variant"
    | "not_found";
  message?: string;
}
