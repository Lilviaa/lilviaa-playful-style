import type { SelectedFreebie } from "./freebies-types";

export const FREEBIES_SELECTION_STORAGE_KEY = "lilviaa-freebies-selection-dev-v2";
export const LEGACY_FREEBIES_SELECTION_KEY = "lilviaa-freebies-selection-dev-v1";
export const FREEBIES_SELECTION_UPDATED_EVENT = "lilviaa-freebies-selection-updated";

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

export function readStoredFreebieSelections(): SelectedFreebie[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FREEBIES_SELECTION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map(normalizeFreebieEntry).filter((item): item is SelectedFreebie => Boolean(item));
      }
    }

    // One-time graceful migration from v1 single-gift storage format
    const legacyRaw = window.localStorage.getItem(LEGACY_FREEBIES_SELECTION_KEY);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw);
      const migrated = normalizeFreebieEntry(legacyParsed);
      window.localStorage.removeItem(LEGACY_FREEBIES_SELECTION_KEY);
      if (migrated) {
        writeStoredFreebieSelections([migrated]);
        return [migrated];
      }
    }
  } catch {
    // Ignore storage access or malformed JSON errors
  }
  return [];
}

export function writeStoredFreebieSelections(gifts: SelectedFreebie[]): void {
  if (typeof window === "undefined") return;
  try {
    if (gifts.length > 0) {
      window.localStorage.setItem(FREEBIES_SELECTION_STORAGE_KEY, JSON.stringify(gifts));
    } else {
      window.localStorage.removeItem(FREEBIES_SELECTION_STORAGE_KEY);
    }
    window.localStorage.removeItem(LEGACY_FREEBIES_SELECTION_KEY);
    window.dispatchEvent(new CustomEvent(FREEBIES_SELECTION_UPDATED_EVENT, { detail: gifts }));
  } catch {
    // Ignore storage quota/access errors
  }
}

export function clearStoredFreebieSelections(): void {
  writeStoredFreebieSelections([]);
}
