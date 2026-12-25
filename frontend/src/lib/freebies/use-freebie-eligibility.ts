import { useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/cart";
import { useCategories, useProducts } from "@/lib/products-api";
import { calculateFreebieEligibility, pruneExcessFreebies } from "./freebies-eligibility";
import { findFreebiesCategory, normalizeCategoryToken } from "./freebies-filter";
import { IS_FREEBIES_MOCK_ENABLED } from "./freebies-service";
import type { FreebiesSettings, SelectedFreebie } from "./freebies-types";
import { useFreebieSelection } from "./use-freebie-selection";
import { useFreebiesRewardProducts, useFreebiesSettings } from "./use-freebies-settings";

const UPDATED_GIFTS_MESSAGE = "Your free gifts have been updated based on your cart.";

/**
 * Reactive cart eligibility hook for the dynamic Buy 2, Get 1 Free feature.
 * Automatically preserves the earliest valid gifts and removes excess or
 * out-of-stock gifts whenever cart quantities, offer settings, or stock change.
 */
export function useFreebieEligibility(options?: { notifyOnAutoRemove?: boolean }) {
  const notifyOnAutoRemove = options?.notifyOnAutoRemove ?? true;
  const { items: cartItems } = useCart();
  const { data: settings, isLoading: isSettingsLoading } = useFreebiesSettings();
  const { data: categories = [], isLoading: isCategoriesLoading } = useCategories();
  const { data: catalogProducts = [], isLoading: isCatalogLoading } = useProducts();
  const { selectedGifts, addGift, replaceGift, removeGift, setGifts, clearGifts } =
    useFreebieSelection();

  const freebiesCategory = useMemo(() => findFreebiesCategory(categories), [categories]);

  // Resolve eligible category metadata dynamically from live categories when ID/slug matches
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

  const eligibility = useMemo(
    () =>
      calculateFreebieEligibility({
        cartItems,
        catalogProducts,
        settings: resolvedSettings,
        selectedGifts,
      }),
    [cartItems, catalogProducts, resolvedSettings, selectedGifts],
  );

  // Fetch reward products automatically when eligible OR when saved gifts need stock validation
  const shouldFetchRewards =
    Boolean(resolvedSettings?.enabled) &&
    (eligibility.allowedFreebies > 0 || selectedGifts.length > 0);

  const {
    data: rewardProducts = [],
    isLoading: isRewardProductsLoading,
    isError: isRewardProductsError,
    refetch: refetchRewardProducts,
  } = useFreebiesRewardProducts(freebiesCategory?.id, shouldFetchRewards);

  const canEvaluate =
    !isSettingsLoading &&
    !isCategoriesLoading &&
    (!isCatalogLoading || cartItems.length === 0);

  const lastNoticeSignatureRef = useRef<string | null>(null);

  // Automatically reconcile excess gifts when cart quantity drops, cart clears, or offer disables
  useEffect(() => {
    if (selectedGifts.length === 0 || !canEvaluate) return;

    if (cartItems.length === 0) {
      clearGifts();
      return;
    }

    if (!resolvedSettings?.enabled) {
      const sig = `disabled-${selectedGifts.map((g) => g.id).join(",")}`;
      clearGifts();
      if (notifyOnAutoRemove && lastNoticeSignatureRef.current !== sig) {
        lastNoticeSignatureRef.current = sig;
        toast.info(UPDATED_GIFTS_MESSAGE);
      }
      return;
    }

    const { retained, removed } = pruneExcessFreebies(selectedGifts, eligibility.allowedFreebies);
    if (removed.length > 0) {
      const sig = `pruned-${removed.map((g) => g.id).join(",")}-to-${eligibility.allowedFreebies}`;
      setGifts(retained);
      if (notifyOnAutoRemove && lastNoticeSignatureRef.current !== sig) {
        lastNoticeSignatureRef.current = sig;
        toast.info(UPDATED_GIFTS_MESSAGE);
      }
    }
  }, [
    selectedGifts,
    canEvaluate,
    cartItems.length,
    resolvedSettings?.enabled,
    eligibility.allowedFreebies,
    setGifts,
    clearGifts,
    notifyOnAutoRemove,
  ]);

  // Validate saved gifts against live published Freebies product stock (across repeated variants!)
  useEffect(() => {
    if (selectedGifts.length === 0 || isRewardProductsLoading || isRewardProductsError) return;
    if (rewardProducts.length === 0) return;

    const usedStockByVariant = new Map<string, number>();
    const valid: SelectedFreebie[] = [];
    const invalid: SelectedFreebie[] = [];

    // Preserve earliest valid gifts first
    const ordered = [...selectedGifts].sort((a, b) => {
      const ta = Date.parse(a.selectedAt) || 0;
      const tb = Date.parse(b.selectedAt) || 0;
      return ta - tb;
    });

    for (const gift of ordered) {
      const product = rewardProducts.find(
        (p) => p.slug === gift.slug || p.id === gift.productId,
      );
      if (!product) {
        invalid.push(gift);
        continue;
      }

      const variant = product.variants?.find(
        (v) => v.id === gift.variantId || v.size === gift.size,
      );
      const totalStock = variant ? Math.max(0, variant.stock) : Math.max(0, product.stock ?? 0);
      const used = usedStockByVariant.get(gift.variantId) ?? 0;

      if (used + 1 <= totalStock) {
        usedStockByVariant.set(gift.variantId, used + 1);
        valid.push(gift);
      } else {
        invalid.push(gift);
      }
    }

    if (invalid.length > 0) {
      const sig = `stock-${invalid.map((g) => g.id).join(",")}`;
      setGifts(valid);
      if (notifyOnAutoRemove && lastNoticeSignatureRef.current !== sig) {
        lastNoticeSignatureRef.current = sig;
        toast.info(UPDATED_GIFTS_MESSAGE);
      }
    }
  }, [
    selectedGifts,
    rewardProducts,
    isRewardProductsLoading,
    isRewardProductsError,
    setGifts,
    notifyOnAutoRemove,
  ]);

  return {
    ...eligibility,
    settings: resolvedSettings,
    freebiesCategory,
    rewardProducts,
    isRewardProductsLoading,
    isRewardProductsError,
    refetchRewardProducts,
    isLoading: isSettingsLoading || isCatalogLoading || isCategoriesLoading,
    addGift,
    replaceGift,
    removeGift,
    clearGifts,
  };
}
