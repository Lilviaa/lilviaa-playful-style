import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import type { Product } from "@/lib/products";
import type {
  AddFreebieGiftInput,
  FreebieActionResult,
  FreebieEligibilityResult,
  SelectedFreebie,
} from "@/lib/freebies";
import { FreebieProgressCard } from "./freebie-progress-card";
import { FreebieUnlockedCard } from "./freebie-unlocked-card";
import { FreebieCartItem } from "./freebie-cart-item";
import { FreebieInlineSelector } from "./freebie-inline-selector";

interface FlyingThumbState {
  image: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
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

const TIER_STORAGE_PREFIX = "lilviaa-freebies-tier-celebrated:";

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
    if (tier <= 0) {
      window.sessionStorage.removeItem(`${TIER_STORAGE_PREFIX}${key}`);
    } else {
      window.sessionStorage.setItem(`${TIER_STORAGE_PREFIX}${key}`, String(tier));
    }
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
  const [replacingGiftId, setReplacingGiftId] = useState<string | null>(null);
  const [userExpandedWhenFull, setUserExpandedWhenFull] = useState(false);
  const [confirmingSlug, setConfirmingSlug] = useState<string | null>(null);
  const [flyingThumb, setFlyingThumb] = useState<FlyingThumbState | null>(null);
  const [celebrationTrigger, setCelebrationTrigger] = useState(0);
  const [celebrationMessage, setCelebrationMessage] = useState<string | null>(null);

  const tierStorageKey = eligibility.eligibleCategorySlug || "default";

  // Trigger subtle celebration whenever allowedFreebies increases (1→2, 3→4, 5→6, etc.)
  useEffect(() => {
    const tier = eligibility.allowedFreebies;
    const prevTier = readCelebratedTier(tierStorageKey);

    if (tier <= 0) {
      if (prevTier !== 0) writeCelebratedTier(tierStorageKey, 0);
      setCelebrationMessage(null);
      return;
    }

    if (tier > prevTier) {
      writeCelebratedTier(tierStorageKey, tier);
      if (prevTier === 0 && tier === 1) {
        setCelebrationMessage("You've unlocked your first free gift!");
      } else if (prevTier === 0 && tier > 1) {
        setCelebrationMessage(`You've unlocked ${tier} free gifts!`);
      } else {
        setCelebrationMessage("You've unlocked another free gift!");
      }
      setCelebrationTrigger((count) => count + 1);
    } else if (tier < prevTier) {
      // Lower stored tier when cart decreases so re-earning triggers a fresh celebration
      writeCelebratedTier(tierStorageKey, tier);
      setCelebrationMessage(null);
    }
  }, [eligibility.allowedFreebies, tierStorageKey]);

  const replacingGift: SelectedFreebie | null = replacingGiftId
    ? eligibility.selectedGifts.find((g) => g.id === replacingGiftId) ?? null
    : null;

  // Clear stale replace target if that gift was removed or pruned automatically
  useEffect(() => {
    if (replacingGiftId && !replacingGift) {
      setReplacingGiftId(null);
    }
  }, [replacingGiftId, replacingGift]);

  const showInlineSelector =
    eligibility.allowedFreebies > 0 &&
    (eligibility.remainingFreebies > 0 || Boolean(replacingGift) || userExpandedWhenFull);

  const handleConfirmGift = async (
    input: AddFreebieGiftInput,
    variantStock: number,
    thumbnailRect: DOMRect | null,
  ) => {
    if (confirmingSlug) return;
    setConfirmingSlug(input.slug);

    try {
      await new Promise((resolve) => setTimeout(resolve, 180));

      let result: FreebieActionResult;
      if (replacingGift) {
        result = onReplaceGift(replacingGift.id, input, {
          variantStock,
          allowDuplicates: eligibility.allowDuplicateFreebies,
        });
      } else {
        result = onAddGift(input, {
          allowedFreebies: eligibility.allowedFreebies,
          variantStock,
          allowDuplicates: eligibility.allowDuplicateFreebies,
        });
      }

      if (!result.ok) {
        toast.error(result.message || "Could not select this free gift.");
        return;
      }

      // Flying thumbnail transition toward the claimed gifts list
      if (!prefersReducedMotion && thumbnailRect && typeof document !== "undefined") {
        const anchor = document.querySelector("[data-freebie-claimed-anchor]");
        const anchorRect = anchor?.getBoundingClientRect();
        if (anchorRect) {
          setFlyingThumb({
            image: input.image,
            fromX: thumbnailRect.left + thumbnailRect.width / 2,
            fromY: thumbnailRect.top + thumbnailRect.height / 2,
            toX: anchorRect.left + 48,
            toY: anchorRect.top + 36,
          });
          window.setTimeout(() => setFlyingThumb(null), 550);
        }
      }

      const willBeComplete =
        !replacingGift && eligibility.selectedFreebiesQuantity + 1 >= eligibility.allowedFreebies;

      if (replacingGift) {
        setReplacingGiftId(null);
        toast.success("Free gift updated successfully!");
      } else if (willBeComplete) {
        setUserExpandedWhenFull(false);
        toast.success("All your free gifts have been added!");
      } else {
        toast.success("Free gift added successfully!");
      }
    } finally {
      setConfirmingSlug(null);
    }
  };

  if (eligibility.status === "hidden") {
    return null;
  }

  return (
    <section
      aria-label="Free Gifts Offer"
      className="space-y-4 pt-2"
      data-freebie-claimed-anchor
    >
      <AnimatePresence mode="wait">
        {eligibility.status === "progress" && (
          <FreebieProgressCard
            key="freebie-progress"
            eligibleQuantity={eligibility.eligibleQuantity}
            requiredQuantity={eligibility.requiredQuantity}
            neededForNextGift={eligibility.neededForNextGift}
            eligibleCategoryName={eligibility.eligibleCategoryName}
            eligibleCategorySlug={eligibility.eligibleCategorySlug}
          />
        )}

        {eligibility.allowedFreebies > 0 && (
          <FreebieUnlockedCard
            key="freebie-unlocked"
            allowedFreebies={eligibility.allowedFreebies}
            selectedFreebiesQuantity={eligibility.selectedFreebiesQuantity}
            remainingFreebies={eligibility.remainingFreebies}
            remainderTowardNext={eligibility.remainderTowardNext}
            requiredQuantity={eligibility.requiredQuantity}
            neededForNextGift={eligibility.neededForNextGift}
            eligibleCategoryName={eligibility.eligibleCategoryName}
            eligibleCategorySlug={eligibility.eligibleCategorySlug}
            celebrationTrigger={celebrationTrigger}
            celebrationMessage={celebrationMessage}
            selectorVisible={showInlineSelector}
            onToggleSelector={() => setUserExpandedWhenFull((prev) => !prev)}
          />
        )}
      </AnimatePresence>

      {/* Claimed Free Gift Cards */}
      {eligibility.selectedGifts.length > 0 && (
        <ul className="space-y-3" aria-label="Selected free gifts">
          <AnimatePresence initial={false}>
            {eligibility.selectedGifts.map((gift, index) => (
              <FreebieCartItem
                key={gift.id}
                gift={gift}
                index={index}
                totalCount={eligibility.selectedGifts.length}
                isReplacing={replacingGiftId === gift.id}
                onChangeGift={(target) => {
                  setReplacingGiftId(target.id);
                  setUserExpandedWhenFull(true);
                }}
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

      {/* Automatic Inline Freebies Selection Section */}
      <AnimatePresence initial={false}>
        {showInlineSelector && (
          <FreebieInlineSelector
            key="freebie-inline-selector"
            products={rewardProducts}
            isLoading={isRewardProductsLoading}
            isError={isRewardProductsError}
            onRetry={onRetryRewardProducts}
            selectedGifts={eligibility.selectedGifts}
            replacingGift={replacingGift}
            onCancelReplace={() => setReplacingGiftId(null)}
            remainingFreebies={eligibility.remainingFreebies}
            allowDuplicateFreebies={eligibility.allowDuplicateFreebies}
            confirmingSlug={confirmingSlug}
            onConfirmGift={handleConfirmGift}
          />
        )}
      </AnimatePresence>

      {/* Flying thumbnail animation */}
      <AnimatePresence>
        {flyingThumb && (
          <motion.img
            src={flyingThumb.image || "/fallback-image.jpg"}
            alt=""
            aria-hidden="true"
            initial={{
              position: "fixed",
              left: flyingThumb.fromX - 36,
              top: flyingThumb.fromY - 36,
              width: 72,
              height: 72,
              opacity: 0.95,
              scale: 1,
              borderRadius: 16,
              zIndex: 100,
              pointerEvents: "none",
              objectFit: "cover",
              boxShadow: "0 16px 36px -12px rgba(84, 54, 34, 0.35)",
            }}
            animate={{
              left: flyingThumb.toX - 36,
              top: flyingThumb.toY - 36,
              scale: 0.35,
              opacity: 0,
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
