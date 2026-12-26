import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { FALLBACK_IMAGE_URL, handleImageFallback } from "@/lib/utils";
import type { Product } from "@/lib/products";
import type {
  AddFreebieGiftInput,
  FreebieActionResult,
  FreebieEligibilityResult,
  SelectedFreebie,
} from "@/lib/freebies";
import { FreebieCompactCard } from "./freebie-compact-card";
import { FreebieCartItem } from "./freebie-cart-item";
import { FreebieSelectionSheet } from "./freebie-selection-sheet";

interface FlyingThumbState {
  image: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  hasTargetInViewport: boolean;
}

interface FreebieCartBannerProps {
  eligibility: FreebieEligibilityResult;
  rewardProducts: Product[];
  isRewardProductsLoading: boolean;
  isRewardProductsError: boolean;
  onRetryRewardProducts: () => void;
  onAddGift: (
    gift: AddFreebieGiftInput,
    constraints: { allowedFreebies: number; variantStock: number; allowDuplicates?: boolean },
  ) => FreebieActionResult;
  onReplaceGift: (
    giftId: string,
    gift: AddFreebieGiftInput,
    constraints: { variantStock: number; allowDuplicates?: boolean },
  ) => FreebieActionResult;
  onRemoveGift: (giftId: string) => void;
}

const TIER_STORAGE_PREFIX = "lilviaa-freebies-p20-tier:";

function readCelebratedTier(key: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.sessionStorage.getItem(`${TIER_STORAGE_PREFIX}${key}`);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeCelebratedTier(key: string, tier: number): void {
  if (typeof window === "undefined") return;
  try {
    if (tier <= 0) window.sessionStorage.removeItem(`${TIER_STORAGE_PREFIX}${key}`);
    else window.sessionStorage.setItem(`${TIER_STORAGE_PREFIX}${key}`, String(tier));
  } catch {
    // ignore storage errors
  }
}

export function FreebieCartBanner({
  eligibility,
  rewardProducts,
  isRewardProductsLoading,
  isRewardProductsError,
  onRetryRewardProducts,
  onAddGift,
  onReplaceGift,
  onRemoveGift,
}: FreebieCartBannerProps) {
  const prefersReducedMotion = useReducedMotion();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [initialQuickViewProduct, setInitialQuickViewProduct] = useState<Product | null>(null);
  const [replacingGiftId, setReplacingGiftId] = useState<string | null>(null);
  const [flyingThumb, setFlyingThumb] = useState<FlyingThumbState | null>(null);
  const [animationKey, setAnimationKey] = useState(0);

  const tierStorageKey = eligibility.eligibleCategorySlug || "default";
  // Track in-memory tier separately so React 19 StrictMode double-effect doesn't suppress animations!
  const lastTierRef = useRef<number>(-1);

  useEffect(() => {
    const tier = eligibility.allowedFreebies;
    const storedTier = readCelebratedTier(tierStorageKey);

    if (tier <= 0) {
      lastTierRef.current = 0;
      if (storedTier !== 0) writeCelebratedTier(tierStorageKey, 0);
      return;
    }

    // Play the opening gift-box animation whenever:
    // 1. User climbs to a higher reward tier (0→1, 1→2, 2→3...), OR
    // 2. User opens the cart for the first time in this session with an unlocked reward
    if (lastTierRef.current === -1) {
      lastTierRef.current = tier;
      if (tier > storedTier || eligibility.remainingFreebies > 0) {
        writeCelebratedTier(tierStorageKey, tier);
        setAnimationKey((k) => k + 1);
      }
      return;
    }

    if (tier > lastTierRef.current) {
      lastTierRef.current = tier;
      writeCelebratedTier(tierStorageKey, tier);
      setAnimationKey((k) => k + 1);
    } else if (tier < lastTierRef.current) {
      lastTierRef.current = tier;
      writeCelebratedTier(tierStorageKey, tier);
    }
  }, [eligibility.allowedFreebies, eligibility.remainingFreebies, tierStorageKey]);

  const replacingGift: SelectedFreebie | null = replacingGiftId
    ? eligibility.selectedGifts.find((g) => g.id === replacingGiftId) ?? null
    : null;

  useEffect(() => {
    if (replacingGiftId && !replacingGift) {
      setReplacingGiftId(null);
    }
  }, [replacingGiftId, replacingGift]);

  const openPicker = (product?: Product) => {
    setReplacingGiftId(null);
    setInitialQuickViewProduct(product ?? null);
    setSheetOpen(true);
  };

  const openReplacePicker = (gift: SelectedFreebie) => {
    setReplacingGiftId(gift.id);
    setInitialQuickViewProduct(null);
    setSheetOpen(true);
  };

  const handleConfirmGift = async (
    input: AddFreebieGiftInput,
    variantStock: number,
    sourceRect: DOMRect | null,
  ) => {
    const result = replacingGift
      ? onReplaceGift(replacingGift.id, input, {
          variantStock,
          allowDuplicates: eligibility.allowDuplicateFreebies,
        })
      : onAddGift(input, {
          allowedFreebies: eligibility.allowedFreebies,
          variantStock,
          allowDuplicates: eligibility.allowDuplicateFreebies,
        });

    if (!result.ok) {
      toast.error(result.message || "Could not select this free gift.");
      return;
    }

    // Close bottom sheet / modal smoothly first
    setSheetOpen(false);
    setInitialQuickViewProduct(null);

    // FLIP fly-to-cart animation using real DOM rects (with viewport fallback)
    if (!prefersReducedMotion && typeof document !== "undefined") {
      const destEl = document.querySelector("[data-freebie-cart-destination]");
      const destRect = destEl?.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const fromX = sourceRect ? sourceRect.left + sourceRect.width / 2 : vw / 2;
      const fromY = sourceRect ? sourceRect.top + sourceRect.height / 2 : vh * 0.42;

      const isVisibleInViewport = Boolean(
        destRect && destRect.bottom > 0 && destRect.top < vh,
      );

      const toX = isVisibleInViewport && destRect ? destRect.left + 64 : vw - 44;
      const toY = isVisibleInViewport && destRect ? destRect.top + 44 : 36;

      setFlyingThumb({
        image: input.image,
        fromX,
        fromY,
        toX,
        toY,
        hasTargetInViewport: isVisibleInViewport,
      });

      window.setTimeout(() => setFlyingThumb(null), 650);
    }

    const willBeComplete =
      !replacingGift &&
      eligibility.selectedFreebiesQuantity + 1 >= eligibility.allowedFreebies;

    if (replacingGift) {
      setReplacingGiftId(null);
      toast.success("Free gift updated!");
    } else if (willBeComplete) {
      toast.success("All your free gifts have been added!");
    } else {
      toast.success("Free gift added! Choose your next gift.");
    }
  };

  if (eligibility.status === "hidden") {
    return null;
  }

  const cardMode: "progress" | "unlocked" | "all-claimed" =
    eligibility.allowedFreebies === 0
      ? "progress"
      : eligibility.remainingFreebies === 0
        ? "all-claimed"
        : "unlocked";

  return (
    <section
      aria-label="Free Gifts Offer"
      className="space-y-3 pt-1"
      data-freebie-cart-destination
    >
      {/* Single compact card combining unlock animation + counter + 3 previews + CTA */}
      <AnimatePresence mode="wait">
        <FreebieCompactCard
          key={cardMode === "progress" ? "p-card" : "u-card"}
          mode={cardMode}
          eligibleQuantity={eligibility.eligibleQuantity}
          requiredQuantity={eligibility.requiredQuantity}
          allowedFreebies={eligibility.allowedFreebies}
          selectedFreebiesQuantity={eligibility.selectedFreebiesQuantity}
          remainingFreebies={eligibility.remainingFreebies}
          remainderTowardNext={eligibility.remainderTowardNext}
          neededForNextGift={eligibility.neededForNextGift}
          eligibleCategoryName={eligibility.eligibleCategoryName}
          eligibleCategorySlug={eligibility.eligibleCategorySlug}
          previewProducts={rewardProducts}
          animationKey={animationKey}
          onOpenPicker={openPicker}
        />
      </AnimatePresence>

      {/* Compact claimed gift cards */}
      {eligibility.selectedGifts.length > 0 && (
        <ul className="space-y-2.5" aria-label="Selected free gifts">
          <AnimatePresence initial={false}>
            {eligibility.selectedGifts.map((gift, index) => (
              <FreebieCartItem
                key={gift.id}
                gift={gift}
                index={index}
                totalCount={eligibility.selectedGifts.length}
                isReplacing={replacingGiftId === gift.id}
                onChangeGift={openReplacePicker}
                onRemoveGift={(target) => {
                  if (replacingGiftId === target.id) setReplacingGiftId(null);
                  onRemoveGift(target.id);
                  toast("Free gift removed");
                }}
              />
            ))}
          </AnimatePresence>
        </ul>
      )}

      {/* Unified Mobile Bottom Sheet / Desktop Modal with Quick View */}
      <FreebieSelectionSheet
        open={sheetOpen}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) {
            setReplacingGiftId(null);
            setInitialQuickViewProduct(null);
          }
        }}
        products={rewardProducts}
        isLoading={isRewardProductsLoading}
        isError={isRewardProductsError}
        onRetry={onRetryRewardProducts}
        allowedFreebies={eligibility.allowedFreebies}
        selectedGifts={eligibility.selectedGifts}
        replacingGift={replacingGift}
        remainingFreebies={eligibility.remainingFreebies}
        allowDuplicateFreebies={eligibility.allowDuplicateFreebies}
        initialProduct={initialQuickViewProduct}
        onConfirmGift={handleConfirmGift}
      />

      {/* FLIP fly-to-cart floating thumbnail overlay */}
      <AnimatePresence>
        {flyingThumb && (
          <motion.img
            src={flyingThumb.image || FALLBACK_IMAGE_URL}
            onError={(e) => handleImageFallback(e, flyingThumb.image)}
            alt=""
            aria-hidden="true"
            initial={{
              position: "fixed",
              left: flyingThumb.fromX - 42,
              top: flyingThumb.fromY - 42,
              width: 84,
              height: 84,
              opacity: 1,
              scale: 1,
              borderRadius: 18,
              zIndex: 130,
              pointerEvents: "none",
              objectFit: "cover",
              boxShadow: "0 18px 40px -10px rgba(234, 123, 142, 0.55)",
              border: "2px solid #fff",
            }}
            animate={{
              left: flyingThumb.toX - 42,
              top: flyingThumb.toY - 42,
              scale: flyingThumb.hasTargetInViewport ? 0.42 : 0.25,
              opacity: 0,
              rotate: 8,
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
