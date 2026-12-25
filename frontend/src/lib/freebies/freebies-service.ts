import type { Product } from "@/lib/products";
import { apiFetch } from "@/lib/api";
import { filterOnlyFreebiesProducts } from "./freebies-filter";
import {
  ALLOW_DUPLICATE_FREEBIES,
  DEFAULT_FREEBIES_CATEGORY_NAME,
  DEFAULT_FREEBIES_CATEGORY_SLUG,
  FREEBIES_REQUIRED_QUANTITY,
  FREEBIES_REWARD_QUANTITY,
  type FreebiesSettings,
  type SaveFreebiesSettingsInput,
} from "./freebies-types";

export const FREEBIES_SETTINGS_STORAGE_KEY = "lilviaa-freebies-settings-dev-v1";
export const FREEBIES_SETTINGS_UPDATED_EVENT = "lilviaa-freebies-settings-updated";

/**
 * Production API integration is active. Kept exported for backwards compatibility
 * with components checking mock status.
 */
export const IS_FREEBIES_MOCK_ENABLED = false;

export const MOCK_FREEBIES_CATEGORY_FALLBACK = {
  id: "mock-freebies-category",
  name: DEFAULT_FREEBIES_CATEGORY_NAME,
  slug: DEFAULT_FREEBIES_CATEGORY_SLUG,
  description: "Dedicated reward category for Buy 2, Get 1 Free gifts.",
  sort_order: 999,
  emoji: "🎁",
  applicable_genders: ["boys", "girls", "unisex"],
};

interface ApiFreebiesSettingsResponse {
  enabled: boolean;
  eligible_category_id: string | null;
  eligible_category_slug: string;
  eligible_category_name: string;
  required_quantity: number;
  reward_category_id: string | null;
  reward_category_slug: string;
  reward_category_name: string;
  reward_quantity: number;
  allow_duplicate_freebies?: boolean;
  updated_at?: string | null;
}

export interface FreebiesServiceAdapter {
  getSettings: () => Promise<FreebiesSettings>;
  saveSettings: (input: SaveFreebiesSettingsInput) => Promise<FreebiesSettings>;
  getRewardProducts: (freebiesCategoryId?: string | null) => Promise<Product[]>;
}

export function getDisabledFreebiesSettings(): FreebiesSettings {
  return {
    enabled: false,
    eligibleCategoryId: null,
    eligibleCategorySlug: "",
    eligibleCategoryName: "",
    requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
    rewardCategoryId: null,
    rewardCategorySlug: DEFAULT_FREEBIES_CATEGORY_SLUG,
    rewardCategoryName: DEFAULT_FREEBIES_CATEGORY_NAME,
    rewardQuantity: FREEBIES_REWARD_QUANTITY,
    allowDuplicateFreebies: ALLOW_DUPLICATE_FREEBIES,
    updatedAt: new Date(0).toISOString(),
    source: "api",
  };
}

function mapApiSettings(raw: ApiFreebiesSettingsResponse): FreebiesSettings {
  return {
    enabled: Boolean(raw.enabled),
    eligibleCategoryId: raw.eligible_category_id ?? null,
    eligibleCategorySlug: raw.eligible_category_slug ?? "",
    eligibleCategoryName: raw.eligible_category_name ?? "",
    requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
    rewardCategoryId: raw.reward_category_id ?? null,
    rewardCategorySlug: DEFAULT_FREEBIES_CATEGORY_SLUG,
    rewardCategoryName: raw.reward_category_name || DEFAULT_FREEBIES_CATEGORY_NAME,
    rewardQuantity: FREEBIES_REWARD_QUANTITY,
    allowDuplicateFreebies: raw.allow_duplicate_freebies ?? ALLOW_DUPLICATE_FREEBIES,
    updatedAt: raw.updated_at || new Date().toISOString(),
    source: "api",
  };
}

export const apiFreebiesAdapter: FreebiesServiceAdapter = {
  async getSettings(): Promise<FreebiesSettings> {
    const res = await apiFetch("/freebies/settings");
    if (!res.ok) {
      return getDisabledFreebiesSettings();
    }
    const data = (await res.json()) as ApiFreebiesSettingsResponse;
    return mapApiSettings(data);
  },

  async saveSettings(input: SaveFreebiesSettingsInput): Promise<FreebiesSettings> {
    const res = await apiFetch("/freebies/settings", {
      method: "PUT",
      body: JSON.stringify({
        enabled: input.enabled,
        eligible_category_id: input.eligibleCategoryId,
        eligible_category_slug: input.eligibleCategorySlug || null,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to save Freebies settings.");
    }

    const updated = mapApiSettings((await res.json()) as ApiFreebiesSettingsResponse);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(FREEBIES_SETTINGS_UPDATED_EVENT, { detail: updated }));
    }
    return updated;
  },

  async getRewardProducts(freebiesCategoryId?: string | null): Promise<Product[]> {
    const res = await apiFetch("/freebies/products");
    if (!res.ok) {
      throw new Error("Failed to fetch freebies products");
    }
    const data = (await res.json()) as Array<Product & { status?: string }>;
    return filterOnlyFreebiesProducts(data, freebiesCategoryId).filter(
      (p) => !p.status || p.status === "published",
    );
  },
};

export const freebiesService: FreebiesServiceAdapter = apiFreebiesAdapter;
