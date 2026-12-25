import { useCallback, useEffect, useRef, useState } from "react";
import {
  FREEBIES_SELECTION_STORAGE_KEY,
  FREEBIES_SELECTION_UPDATED_EVENT,
  clearStoredFreebieSelections,
  createSelectedFreebieId,
  readStoredFreebieSelections,
  writeStoredFreebieSelections,
  type FreebieStorageScope,
} from "./freebies-selection-storage";
import { getVariantRemainingStock } from "./freebies-eligibility";
import {
  ALLOW_DUPLICATE_FREEBIES,
  type FreebieActionResult,
  type SelectedFreebie,
} from "./freebies-types";

export interface AddFreebieGiftInput {
  productId: string;
  slug: string;
  name: string;
  variantId: string;
  size: string;
  image: string;
  originalPrice: number;
  categorySlug: string;
  maxQty: number;
}

export function useFreebieSelection(storageScope: FreebieStorageScope = "cart") {
  const [selectedGifts, setSelectedGiftsState] = useState<SelectedFreebie[]>(() =>
    readStoredFreebieSelections(storageScope),
  );
  // Keep synchronous ref so rapid double-clicks never exceed allowedFreebies or stock
  const latestGiftsRef = useRef<SelectedFreebie[]>(selectedGifts);

  const commitGifts = useCallback(
    (next: SelectedFreebie[]) => {
      latestGiftsRef.current = next;
      setSelectedGiftsState(next);
      writeStoredFreebieSelections(next, storageScope);
    },
    [storageScope],
  );

  useEffect(() => {
    const next = readStoredFreebieSelections(storageScope);
    latestGiftsRef.current = next;
    setSelectedGiftsState(next);
  }, [storageScope]);

  useEffect(() => {
    latestGiftsRef.current = selectedGifts;
  }, [selectedGifts]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleSync = (event: Event) => {
      const custom = event as CustomEvent<{ scope?: FreebieStorageScope; gifts?: SelectedFreebie[] } | SelectedFreebie[]>;
      const detail = custom.detail;
      if (detail && !Array.isArray(detail) && detail.scope && detail.scope !== storageScope) {
        return;
      }
      const next = Array.isArray(detail)
        ? detail
        : Array.isArray(detail?.gifts)
          ? detail.gifts
          : readStoredFreebieSelections(storageScope);
      latestGiftsRef.current = next;
      setSelectedGiftsState(next);
    };

    const handleStorage = (event: StorageEvent) => {
      if (storageScope === "cart" && event.key === FREEBIES_SELECTION_STORAGE_KEY) {
        const next = readStoredFreebieSelections(storageScope);
        latestGiftsRef.current = next;
        setSelectedGiftsState(next);
      }
    };

    window.addEventListener(FREEBIES_SELECTION_UPDATED_EVENT, handleSync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(FREEBIES_SELECTION_UPDATED_EVENT, handleSync);
      window.removeEventListener("storage", handleStorage);
    };
  }, [storageScope]);

  const addGift = useCallback(
    (
      input: AddFreebieGiftInput,
      constraints: {
        allowedFreebies: number;
        variantStock: number;
        allowDuplicates?: boolean;
      },
    ): FreebieActionResult => {
      const current = latestGiftsRef.current;
      const allowDuplicates = constraints.allowDuplicates ?? ALLOW_DUPLICATE_FREEBIES;
      const currentQty = current.reduce((sum, g) => sum + (g.quantity || 1), 0);

      if (currentQty >= constraints.allowedFreebies) {
        return {
          ok: false,
          reason: "limit_reached",
          message: "You have already selected all your unlocked free gifts.",
        };
      }

      if (!allowDuplicates && current.some((g) => g.productId === input.productId)) {
        return {
          ok: false,
          reason: "duplicate_not_allowed",
          message: "Please choose a different free gift.",
        };
      }

      const remainingStock = getVariantRemainingStock(
        input.variantId,
        constraints.variantStock,
        current,
      );
      if (remainingStock <= 0) {
        return {
          ok: false,
          reason: "out_of_stock",
          message: "No more stock is available for this size.",
        };
      }

      const newGift: SelectedFreebie = {
        id: createSelectedFreebieId(),
        productId: input.productId,
        slug: input.slug,
        name: input.name,
        variantId: input.variantId,
        size: input.size,
        image: input.image,
        quantity: 1,
        originalPrice: input.originalPrice,
        finalPrice: 0,
        categorySlug: input.categorySlug || "freebies",
        isFreebie: true,
        maxQty: constraints.variantStock,
        selectedAt: new Date().toISOString(),
      };

      commitGifts([...current, newGift]);
      return { ok: true };
    },
    [commitGifts],
  );

  const replaceGift = useCallback(
    (
      giftId: string,
      input: AddFreebieGiftInput,
      constraints: {
        variantStock: number;
        allowDuplicates?: boolean;
      },
    ): FreebieActionResult => {
      const current = latestGiftsRef.current;
      const idx = current.findIndex((g) => g.id === giftId);
      if (idx < 0) {
        return { ok: false, reason: "not_found", message: "Gift slot not found." };
      }

      const allowDuplicates = constraints.allowDuplicates ?? ALLOW_DUPLICATE_FREEBIES;
      if (
        !allowDuplicates &&
        current.some((g) => g.id !== giftId && g.productId === input.productId)
      ) {
        return {
          ok: false,
          reason: "duplicate_not_allowed",
          message: "Please choose a different free gift.",
        };
      }

      const remainingStock = getVariantRemainingStock(
        input.variantId,
        constraints.variantStock,
        current,
        giftId,
      );
      if (remainingStock <= 0) {
        return {
          ok: false,
          reason: "out_of_stock",
          message: "No more stock is available for this size.",
        };
      }

      const existing = current[idx];
      const next = [...current];
      next[idx] = {
        ...existing,
        productId: input.productId,
        slug: input.slug,
        name: input.name,
        variantId: input.variantId,
        size: input.size,
        image: input.image,
        quantity: 1,
        originalPrice: input.originalPrice,
        finalPrice: 0,
        categorySlug: input.categorySlug || "freebies",
        isFreebie: true,
        maxQty: constraints.variantStock,
        // Preserve original selection order so FIFO pruning stays fair
        selectedAt: existing.selectedAt,
      };
      commitGifts(next);
      return { ok: true };
    },
    [commitGifts],
  );

  const removeGift = useCallback(
    (giftId: string) => {
      const next = latestGiftsRef.current.filter((g) => g.id !== giftId);
      commitGifts(next);
    },
    [commitGifts],
  );

  const setGifts = useCallback(
    (next: SelectedFreebie[]) => {
      commitGifts(next);
    },
    [commitGifts],
  );

  const clearGifts = useCallback(() => {
    latestGiftsRef.current = [];
    setSelectedGiftsState([]);
    clearStoredFreebieSelections(storageScope);
  }, [storageScope]);

  return {
    selectedGifts,
    addGift,
    replaceGift,
    removeGift,
    setGifts,
    clearGifts,
  };
}
