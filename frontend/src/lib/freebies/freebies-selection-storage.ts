import type { SelectedFreebie } from "./freebies-types";

export const FREEBIES_SELECTION_STORAGE_KEY = "lilviaa-freebies-selection-dev-v2";
export const BUY_NOW_FREEBIES_STORAGE_KEY = "lilviaa-freebies-buynow-selection-v1";
export const LEGACY_FREEBIES_SELECTION_KEY = "lilviaa-freebies-selection-dev-v1";
export const FREEBIES_SELECTION_UPDATED_EVENT = "lilviaa-freebies-selection-updated";

export type FreebieStorageScope = "cart" | "buy_now";

function getStorage(scope: FreebieStorageScope): Storage | null {
  if (typeof window === "undefined") return null;
  return scope === "buy_now" ? window.sessionStorage : window.localStorage;
}

function getStorageKey(scope: FreebieStorageScope): string {
  return scope === "buy_now" ? BUY_NOW_FREEBIES_STORAGE_KEY : FREEBIES_SELECTION_STORAGE_KEY;
}

function normalizeFreebieEntry(raw: unknown): SelectedFreebie | null {
  if (!raw || typeof raw !== "object") return null;
  const entry = raw as Partial<SelectedFreebie>;
  if (
    typeof entry.productId !== "string" ||
    typeof entry.slug !== "string" ||
    typeof entry.name !== "string" ||
    typeof entry.size !== "string" ||
    typeof entry.variantId !== "string"
  ) {
    return null;
  }

  return {
    id:
      typeof entry.id === "string" && entry.id.trim()
        ? entry.id
        : `gift-${entry.variantId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productId: entry.productId,
    slug: entry.slug,
    name: entry.name,
    variantId: entry.variantId,
    size: entry.size,
    image: typeof entry.image === "string" ? entry.image : "",
    quantity: 1,
    originalPrice: typeof entry.originalPrice === "number" && Number.isFinite(entry.originalPrice) ? entry.originalPrice : 0,
    finalPrice: 0,
    categorySlug: typeof entry.categorySlug === "string" ? entry.categorySlug : "freebies",
    isFreebie: true,
    maxQty: typeof entry.maxQty === "number" && entry.maxQty > 0 ? entry.maxQty : 1,
    selectedAt: typeof entry.selectedAt === "string" ? entry.selectedAt : new Date().toISOString(),
  };
}

export function createSelectedFreebieId(): string {
  return `gift-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function readStoredFreebieSelections(scope: FreebieStorageScope = "cart"): SelectedFreebie[] {
  const storage = getStorage(scope);
  if (!storage) return [];
  const key = getStorageKey(scope);
  try {
    const raw = storage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map(normalizeFreebieEntry).filter((item): item is SelectedFreebie => Boolean(item));
      }
    }

    // One-time graceful migration from v1 single-gift storage format (cart scope only)
    if (scope === "cart") {
      const legacyRaw = storage.getItem(LEGACY_FREEBIES_SELECTION_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        const migrated = normalizeFreebieEntry(legacyParsed);
        storage.removeItem(LEGACY_FREEBIES_SELECTION_KEY);
        if (migrated) {
          writeStoredFreebieSelections([migrated], scope);
          return [migrated];
        }
      }
    }
  } catch {
    // Ignore storage access or malformed JSON errors
  }
  return [];
}

export function writeStoredFreebieSelections(
  gifts: SelectedFreebie[],
  scope: FreebieStorageScope = "cart",
): void {
  const storage = getStorage(scope);
  if (!storage) return;
  const key = getStorageKey(scope);
  try {
    if (gifts.length > 0) {
      storage.setItem(key, JSON.stringify(gifts));
    } else {
      storage.removeItem(key);
    }
    if (scope === "cart") {
      storage.removeItem(LEGACY_FREEBIES_SELECTION_KEY);
    }
    window.dispatchEvent(
      new CustomEvent(FREEBIES_SELECTION_UPDATED_EVENT, { detail: { scope, gifts } }),
    );
  } catch {
    // Ignore storage quota/access errors
  }
}

export function clearStoredFreebieSelections(scope: FreebieStorageScope = "cart"): void {
  writeStoredFreebieSelections([], scope);
}
