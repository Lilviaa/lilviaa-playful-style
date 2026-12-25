import { useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/cart";
import { useCategories, useProducts } from "@/lib/products-api";
import { calculateFreebieEligibility } from "./freebies-eligibility";
import { findFreebiesCategory, normalizeCategoryToken } from "./freebies-filter";
import { IS_FREEBIES_MOCK_ENABLED } from "./freebies-service";
import type { FreebiesSettings } from "./freebies-types";
import { useFreebieSelection } from "./use-freebie-selection";
import { useFreebiesRewardProducts, useFreebiesSettings } from "./use-freebies-settings";

const REMOVED_ELIGIBILITY_MESSAGE =
  "Your free gift was removed because the offer requires 2 eligible products.";

/**
 * Reactive cart eligibility hook for the Buy 2, Get 1 Free feature.
 * Automatically reconciles claimed gifts when cart items, offer settings,
 * or reward product stock change.
 */
export function useFreebieEligibility(options?: { notifyOnAutoRemove?: boolean }) {
  const notifyOnAutoRemove = options?.notifyOnAutoRemove ?? true;
  const { items: cartItems } = useCart();
  const { data: settings, isLoading: isSettingsLoading } = useFreebiesSettings();
  const { data: categories = [], isLoading: isCategoriesLoading } = useCategories();
  const { data: catalogProducts = [], isLoading: isCatalogLoading } = useProducts();
  const { selectedGift, selectGift, replaceGift, removeGift, clearGift } = useFreebieSelection();

  const freebiesCategory = useMemo(() => findFreebiesCategory(categories), [categories]);

  // Resolve eligible category name/slug dynamically from live categories when ID matches
  const resolvedSettings = useMemo<FreebiesSettings | null>(() => {
    if (!settings) return null;
    if (!settings.enabled || !IS_FREEBIES_MOCK_ENABLED) {
      return { ...settings, enabled: false };
    }
    const matchedCat = categories.find(
      (cat) =>
        (settings.eligibleCategoryId && cat.id === settings.eligibleCategoryId) ||
        (settings.eligibleCategorySlug &&
          normalizeCategoryToken(cat.slug) === normalizeCategoryToken(settings.eligibleCategorySlug)),
    );
    return {
      ...settings,
      eligibleCategoryId: matchedCat?.id ?? settings.eligibleCategoryId,
      eligibleCategorySlug: matchedCat?.slug ?? settings.eligibleCategorySlug,
      eligibleCategoryName: matchedCat?.name ?? settings.eligibleCategoryName,
      rewardCategoryId: freebiesCategory?.id ?? settings.rewardCategoryId,
      rewardCategoryName: freebiesCategory?.name ?? settings.rewardCategoryName,
    };
  }, [settings, categories, freebiesCategory]);

  // Fetch reward products only when there is a saved gift to validate or the offer is active
  const shouldFetchRewards = Boolean(selectedGift) && Boolean(resolvedSettings?.enabled);
  const { data: rewardProducts = [] } = useFreebiesRewardProducts(
    freebiesCategory?.id,
    shouldFetchRewards,
  );

  // Track whether we had valid catalog data before auto-removing a gift
  const canEvaluate =
    !isSettingsLoading &&
    !isCategoriesLoading &&
    (!isCatalogLoading || cartItems.length === 0);

  const eligibility = useMemo(
    () =>
      calculateFreebieEligibility({
        cartItems,
        catalogProducts,
        settings: resolvedSettings,
        selectedGift,
      }),
    [cartItems, catalogProducts, resolvedSettings, selectedGift],
  );

  const lastRemovedKeyRef = useRef<string | null>(null);

  // Auto-clear selected gift when cart is emptied, offer is disabled, or eligibility drops below 2
  useEffect(() => {
    if (!selectedGift || !canEvaluate) return;

    const removalKey = `${selectedGift.variantId}-${selectedGift.selectedAt}`;

    if (cartItems.length === 0) {
      clearGift();
      return;
    }

    if (!resolvedSettings?.enabled) {
      clearGift();
      if (notifyOnAutoRemove && lastRemovedKeyRef.current !== removalKey) {
        lastRemovedKeyRef.current = removalKey;
        toast.info("Your free gift was removed because the Freebies offer is currently disabled.");
      }
      return;
    }

    if (eligibility.eligibleCount < eligibility.requiredQuantity) {
      clearGift();
      if (notifyOnAutoRemove && lastRemovedKeyRef.current !== removalKey) {
        lastRemovedKeyRef.current = removalKey;
        toast.info(REMOVED_ELIGIBILITY_MESSAGE);
      }
    }
  }, [
    selectedGift,
    canEvaluate,
    cartItems.length,
    resolvedSettings?.enabled,
    eligibility.eligibleCount,
    eligibility.requiredQuantity,
    clearGift,
    notifyOnAutoRemove,
  ]);

  // Validate saved gift variant stock when reward products are loaded
  useEffect(() => {
    if (!selectedGift || rewardProducts.length === 0) return;

    const matchedProduct = rewardProducts.find(
      (p) => p.slug === selectedGift.slug || p.id === selectedGift.productId,
    );
    if (!matchedProduct) {
      clearGift();
      if (notifyOnAutoRemove) {
        toast.info("Your previously selected free gift is no longer available. Please choose another.");
      }
      return;
    }

    const matchedVariant = matchedProduct.variants?.find(
      (v) => v.id === selectedGift.variantId || v.size === selectedGift.size,
    );
    const availableStock = matchedVariant ? matchedVariant.stock : (matchedProduct.stock ?? 0);

    if (availableStock <= 0) {
      clearGift();
      if (notifyOnAutoRemove) {
        toast.info(
          `${selectedGift.name} (${selectedGift.size}) is now out of stock. Please choose another free gift.`,
        );
      }
    }
  }, [selectedGift, rewardProducts, clearGift, notifyOnAutoRemove]);

  return {
    ...eligibility,
    settings: resolvedSettings,
    freebiesCategory,
    isLoading: isSettingsLoading || isCatalogLoading || isCategoriesLoading,
    selectGift,
    replaceGift,
    removeGift,
    clearGift,
  };
}
