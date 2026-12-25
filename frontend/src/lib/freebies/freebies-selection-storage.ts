import type { FreebieSelectedGift } from "./freebies-types";

export const FREEBIES_SELECTION_STORAGE_KEY = "lilviaa-freebies-selection-dev-v1";
export const FREEBIES_SELECTION_UPDATED_EVENT = "lilviaa-freebies-selection-updated";

export function readStoredFreebieSelection(): FreebieSelectedGift | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(FREEBIES_SELECTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FreebieSelectedGift>;
    if (
      !parsed ||
      typeof parsed.productId !== "string" ||
      typeof parsed.slug !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.size !== "string" ||
      typeof parsed.variantId !== "string"
    ) {
      return null;
    }
    return {
      productId: parsed.productId,
      slug: parsed.slug,
      name: parsed.name,
      size: parsed.size,
      variantId: parsed.variantId,
      image: typeof parsed.image === "string" ? parsed.image : "",
      originalPrice: typeof parsed.originalPrice === "number" ? parsed.originalPrice : 0,
      categorySlug: typeof parsed.categorySlug === "string" ? parsed.categorySlug : "freebies",
      maxQty: typeof parsed.maxQty === "number" ? parsed.maxQty : 1,
      selectedAt: typeof parsed.selectedAt === "string" ? parsed.selectedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function writeStoredFreebieSelection(gift: FreebieSelectedGift | null): void {
  if (typeof window === "undefined") return;
  try {
    if (gift) {
      window.localStorage.setItem(FREEBIES_SELECTION_STORAGE_KEY, JSON.stringify(gift));
    } else {
      window.localStorage.removeItem(FREEBIES_SELECTION_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent(FREEBIES_SELECTION_UPDATED_EVENT, { detail: gift }));
  } catch {
    // Ignore storage quota/access errors
  }
}

export function clearStoredFreebieSelection(): void {
  writeStoredFreebieSelection(null);
}
