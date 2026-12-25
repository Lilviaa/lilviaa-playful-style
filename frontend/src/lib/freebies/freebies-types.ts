export const FREEBIES_REQUIRED_QUANTITY = 2 as const;
export const FREEBIES_REWARD_QUANTITY = 1 as const;
export const DEFAULT_FREEBIES_CATEGORY_SLUG = "freebies" as const;
export const DEFAULT_FREEBIES_CATEGORY_NAME = "Freebies" as const;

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
  updatedAt: string;
  source: FreebiesDataSource;
}

export interface FreebieSelectedGift {
  productId: string;
  slug: string;
  name: string;
  size: string;
  variantId: string;
  image: string;
  originalPrice: number;
  categorySlug: string;
  maxQty: number;
  selectedAt: string;
}

export type FreebieEligibilityStatus = "hidden" | "progress" | "unlocked" | "claimed";

export interface FreebieEligibilityResult {
  status: FreebieEligibilityStatus;
  isEnabled: boolean;
  eligibleCount: number;
  requiredQuantity: typeof FREEBIES_REQUIRED_QUANTITY;
  remainingCount: number;
  progressPercent: number;
  eligibleCategorySlug: string;
  eligibleCategoryName: string;
  selectedGift: FreebieSelectedGift | null;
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
  reason: "eligibility_lost" | "offer_disabled" | "category_changed" | "out_of_stock" | "invalid_selection";
  message: string;
}
