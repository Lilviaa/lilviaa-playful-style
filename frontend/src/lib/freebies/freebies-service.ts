import type { Product } from "@/lib/products";
import { apiFetch } from "@/lib/api";
import { filterOnlyFreebiesProducts } from "./freebies-filter";
import {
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
 * Mock data and frontend-only offer activation are enabled strictly in development
 * (or when VITE_ENABLE_FREEBIES_MOCK === "true" is explicitly set).
 * In production builds, mock activation stays disabled until the backend API is connected.
 */
export const IS_FREEBIES_MOCK_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_FREEBIES_MOCK === "true";

export const MOCK_FREEBIES_CATEGORY_FALLBACK = {
  id: "mock-freebies-category",
  name: DEFAULT_FREEBIES_CATEGORY_NAME,
  slug: DEFAULT_FREEBIES_CATEGORY_SLUG,
  description: "Dedicated reward category for Buy 2, Get 1 Free gifts (mock fallback).",
  sort_order: 999,
  emoji: "🎁",
  applicable_genders: ["unisex"],
};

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
    updatedAt: new Date(0).toISOString(),
    source: "mock",
  };
}

export function getDefaultMockFreebiesSettings(): FreebiesSettings {
  return {
    enabled: true,
    eligibleCategoryId: null,
    eligibleCategorySlug: "ethnic-shirt",
    eligibleCategoryName: "Ethnic Shirt",
    requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
    rewardCategoryId: null,
    rewardCategorySlug: DEFAULT_FREEBIES_CATEGORY_SLUG,
    rewardCategoryName: DEFAULT_FREEBIES_CATEGORY_NAME,
    rewardQuantity: FREEBIES_REWARD_QUANTITY,
    updatedAt: new Date().toISOString(),
    source: "mock",
  };
}

function readStoredMockSettings(): FreebiesSettings {
  if (typeof window === "undefined") {
    return getDisabledFreebiesSettings();
  }
  if (!IS_FREEBIES_MOCK_ENABLED) {
    return getDisabledFreebiesSettings();
  }
  try {
    const raw = window.localStorage.getItem(FREEBIES_SETTINGS_STORAGE_KEY);
    if (!raw) return getDefaultMockFreebiesSettings();
    const parsed = JSON.parse(raw) as Partial<FreebiesSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      eligibleCategoryId: parsed.eligibleCategoryId ?? null,
      eligibleCategorySlug: typeof parsed.eligibleCategorySlug === "string" ? parsed.eligibleCategorySlug : "ethnic-shirt",
      eligibleCategoryName: typeof parsed.eligibleCategoryName === "string" ? parsed.eligibleCategoryName : "Ethnic Shirt",
      requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
      rewardCategoryId: parsed.rewardCategoryId ?? null,
      rewardCategorySlug: DEFAULT_FREEBIES_CATEGORY_SLUG,
      rewardCategoryName: typeof parsed.rewardCategoryName === "string" ? parsed.rewardCategoryName : DEFAULT_FREEBIES_CATEGORY_NAME,
      rewardQuantity: FREEBIES_REWARD_QUANTITY,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
      source: "mock",
    };
  } catch {
    return getDefaultMockFreebiesSettings();
  }
}

function writeStoredMockSettings(settings: FreebiesSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FREEBIES_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent(FREEBIES_SETTINGS_UPDATED_EVENT, { detail: settings }));
  } catch {
    // Ignore storage quota/access errors
  }
}

async function fetchFreebiesProductsFromApi(freebiesCategoryId?: string | null): Promise<Product[]> {
  const params = new URLSearchParams({ category: DEFAULT_FREEBIES_CATEGORY_SLUG });
  const res = await apiFetch(`/products?${params.toString()}`);
  if (!res.ok) {
    throw new Error("Failed to fetch freebies products");
  }
  const data = (await res.json()) as Array<Product & { status?: string }>;
  // Only expose published, Freebies-category products to customers
  return filterOnlyFreebiesProducts(data, freebiesCategoryId).filter(
    (p) => !p.status || p.status === "published",
  );
}

/**
 * Development-only mock service adapter.
 * Settings are stored in localStorage so changes persist across page refreshes.
 * Reward products are fetched from the existing read-only products API endpoint.
 */
export const mockFreebiesAdapter: FreebiesServiceAdapter = {
  async getSettings(): Promise<FreebiesSettings> {
    if (!IS_FREEBIES_MOCK_ENABLED) {
      return getDisabledFreebiesSettings();
    }
    return readStoredMockSettings();
  },

  async saveSettings(input: SaveFreebiesSettingsInput): Promise<FreebiesSettings> {
    if (!IS_FREEBIES_MOCK_ENABLED) {
      throw new Error("Freebies backend API is not connected yet. Mock saving is disabled in production.");
    }
    // Brief simulated latency so loading states are clearly visible and testable
    await new Promise((resolve) => setTimeout(resolve, 450));

    const nextSettings: FreebiesSettings = {
      enabled: input.enabled,
      eligibleCategoryId: input.eligibleCategoryId,
      eligibleCategorySlug: input.eligibleCategorySlug,
      eligibleCategoryName: input.eligibleCategoryName,
      requiredQuantity: FREEBIES_REQUIRED_QUANTITY,
      rewardCategoryId: input.rewardCategoryId ?? null,
      rewardCategorySlug: DEFAULT_FREEBIES_CATEGORY_SLUG,
      rewardCategoryName: input.rewardCategoryName ?? DEFAULT_FREEBIES_CATEGORY_NAME,
      rewardQuantity: FREEBIES_REWARD_QUANTITY,
      updatedAt: new Date().toISOString(),
      source: "mock",
    };

    writeStoredMockSettings(nextSettings);
    return nextSettings;
  },

  async getRewardProducts(freebiesCategoryId?: string | null): Promise<Product[]> {
    return fetchFreebiesProductsFromApi(freebiesCategoryId);
  },
};

/**
 * Active service adapter.
 * BACKEND HANDOVER: Replace `mockFreebiesAdapter` with an API-backed adapter once
 * `/api/v1/freebies/settings` and `/api/v1/freebies/products` are implemented.
 * See `docs/FREEBIES_BACKEND_HANDOVER.md` for the exact API contract.
 */
export const freebiesService: FreebiesServiceAdapter = mockFreebiesAdapter;
