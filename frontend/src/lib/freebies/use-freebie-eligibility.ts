import { useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { useCart, type CartItem } from "@/lib/cart";
import { useCategories, useProducts } from "@/lib/products-api";
import { calculateFreebieEligibility, pruneExcessFreebies, type CartCategoryLookupItem } from "./freebies-eligibility";
import { findFreebiesCategory, normalizeCategoryToken } from "./freebies-filter";
import type { FreebieStorageScope } from "./freebies-selection-storage";
import type { FreebiesSettings, SelectedFreebie } from "./freebies-types";
import { useFreebieSelection } from "./use-freebie-selection";
import { useFreebiesRewardProducts, useFreebiesSettings } from "./use-freebies-settings";

const UPDATED_GIFTS_MESSAGE = "Your free gifts have been updated based on your cart.";

/**
 * Reactive cart / buy-now eligibility hook for the dynamic Buy 2, Get 1 Free feature.
 * Automatically preserves the earliest valid gifts and removes excess or
 * out-of-stock gifts whenever quantities, offer settings, or stock change.
 */
export function useFreebieEligibility(options?: {
  notifyOnAutoRemove?: boolean;
  overrideItems?: CartItem[];
  storageScope?: FreebieStorageScope;
}) {
  const notifyOnAutoRemove = options?.notifyOnAutoRemove ?? true;
  const storageScope = options?.storageScope ?? "cart";
  const { items: storeCartItems } = useCart();
  const activeItems = options?.overrideItems ?? storeCartItems;

  const { data: settings, isLoading: isSettingsLoading } = useFreebiesSettings();
  const { data: categories = [], isLoading: isCategoriesLoading } = useCategories();

  // Avoid fetching the full product catalog unless a cart item lacks embedded category metadata
  const needsCatalogFallback = activeItems.some((it) => !it.category && !it.category_id);
  const { data: catalogProducts = [], isLoading: isCatalogLoading } = useProducts(
    undefined,
    undefined,
    undefined,
    needsCatalogFallback,
  );

  const { selectedGifts, addGift, replaceGift, removeGift, setGifts, clearGifts } =
    useFreebieSelection(storageScope);

  const freebiesCategory = useMemo(() => findFreebiesCategory(categories), [categories]);

  // Resolve eligible category metadata from backend settings + live categories
  const resolvedSettings = useMemo<FreebiesSettings | null>(() => {
    if (!settings) return null;
    if (!settings.enabled) {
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
      rewardCategoryId: settings.rewardCategoryId ?? freebiesCategory?.id ?? null,
      rewardCategoryName: settings.rewardCategoryName || freebiesCategory?.name || "Freebies",
    };
  }, [settings, categories, freebiesCategory]);

  // Merge embedded item category metadata with fallback catalog products so we save API egress
  const effectiveCatalogLookup = useMemo<CartCategoryLookupItem[]>(() => {
    const bySlug = new Map<string, CartCategoryLookupItem>();
    for (const prod of catalogProducts) {
      if (prod.slug) {
        bySlug.set(prod.slug.toLowerCase(), prod);
      }
    }
    for (const it of activeItems) {
      if ((it.category || it.category_id) && it.slug) {
        const key = it.slug.toLowerCase();
        if (!bySlug.has(key)) {
          bySlug.set(key, {
            slug: it.slug,
            category: it.category ?? null,
            category_slug: it.category ?? null,
            category_id: it.category_id ?? null,
          });
        }
      }
    }
    return Array.from(bySlug.values());
  }, [catalogProducts, activeItems]);

  const eligibility = useMemo(
    () =>
      calculateFreebieEligibility({
        cartItems: activeItems,
        catalogProducts: effectiveCatalogLookup,
        settings: resolvedSettings,
        selectedGifts,
      }),
    [activeItems, effectiveCatalogLookup, resolvedSettings, selectedGifts],
  );

  // Fetch reward products only when eligible OR when saved gifts need stock validation
  const shouldFetchRewards =
    Boolean(resolvedSettings?.enabled) &&
    (eligibility.allowedFreebies > 0 || selectedGifts.length > 0);

  const {
    data: rewardProducts = [],
    isLoading: isRewardProductsLoading,
    isError: isRewardProductsError,
    refetch: refetchRewardProducts,
  } = useFreebiesRewardProducts(resolvedSettings?.rewardCategoryId ?? freebiesCategory?.id, shouldFetchRewards);

  const canEvaluate =
    !isSettingsLoading &&
    !isCategoriesLoading &&
    (!needsCatalogFallback || !isCatalogLoading || activeItems.length === 0);

  const lastNoticeSignatureRef = useRef<string | null>(null);

  // Automatically reconcile excess gifts when quantity drops, cart clears, or offer disables
  useEffect(() => {
    if (selectedGifts.length === 0 || !canEvaluate) return;

    if (activeItems.length === 0) {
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
    activeItems.length,
    resolvedSettings?.enabled,
    eligibility.allowedFreebies,
    setGifts,
    clearGifts,
    notifyOnAutoRemove,
  ]);

  // Validate saved gifts against live published Freebies product stock (across repeated variants)
  useEffect(() => {
    if (selectedGifts.length === 0 || isRewardProductsLoading || isRewardProductsError) return;
    if (!shouldFetchRewards) return;

    const usedStockByVariant = new Map<string, number>();
    const valid: SelectedFreebie[] = [];
    const invalid: SelectedFreebie[] = [];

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
    shouldFetchRewards,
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
    isLoading: isSettingsLoading || (needsCatalogFallback && isCatalogLoading) || isCategoriesLoading,
    addGift,
    replaceGift,
    removeGift,
    clearGifts,
  };
}
