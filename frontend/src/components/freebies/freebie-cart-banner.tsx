import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  type FreebieEligibilityResult,
  type FreebieSelectedGift,
  useFreebiesRewardProducts,
} from "@/lib/freebies";
import { FreebieProgressCard } from "./freebie-progress-card";
import { FreebieUnlockedCard, clearFreebieCelebrationFlag } from "./freebie-unlocked-card";
import { FreebieSelectionModal } from "./freebie-selection-modal";

interface FlyingThumbState {
  image: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

interface FreebieCartBannerProps {
  eligibility: FreebieEligibilityResult;
  freebiesCategoryId?: string | null;
  modalOpen: boolean;
  onModalOpenChange: (open: boolean) => void;
  onSelectGift: (gift: FreebieSelectedGift) => void;
  onRemoveGift?: () => void;
}

export function FreebieCartBanner({
  eligibility,
  freebiesCategoryId,
  modalOpen,
  onModalOpenChange,
  onSelectGift,
}: FreebieCartBannerProps) {
  const prefersReducedMotion = useReducedMotion();
  const [flyingThumb, setFlyingThumb] = useState<FlyingThumbState | null>(null);

  const shouldFetchProducts =
    modalOpen || eligibility.status === "unlocked" || eligibility.status === "claimed";

  const {
    data: rewardProducts = [],
    isLoading: isProductsLoading,
    isError: isProductsError,
    refetch: refetchProducts,
  } = useFreebiesRewardProducts(freebiesCategoryId, shouldFetchProducts);

  const celebrationKey = `${eligibility.eligibleCategorySlug}-${eligibility.requiredQuantity}`;

  // Clear celebration flag when customer drops below eligibility so re-unlocking animates again
  useEffect(() => {
    if (eligibility.status === "hidden" || eligibility.status === "progress") {
      clearFreebieCelebrationFlag(celebrationKey);
    }
  }, [eligibility.status, celebrationKey]);

  const handleConfirmGift = async (gift: FreebieSelectedGift, thumbnailRect: DOMRect | null) => {
    const isReplacement = Boolean(eligibility.selectedGift);

    // Short loading state for tactile feedback
    await new Promise((resolve) => setTimeout(resolve, 260));

    // Trigger flying thumbnail toward the cart anchor if reduced motion is off
    if (!prefersReducedMotion && thumbnailRect && typeof document !== "undefined") {
      const anchor = document.querySelector("[data-freebie-cart-anchor]");
      const anchorRect = anchor?.getBoundingClientRect();
      if (anchorRect) {
        setFlyingThumb({
          image: gift.image,
          fromX: thumbnailRect.left + thumbnailRect.width / 2,
          fromY: thumbnailRect.top + thumbnailRect.height / 2,
          toX: anchorRect.left + 56,
          toY: anchorRect.top + 56,
        });
        window.setTimeout(() => setFlyingThumb(null), 580);
      }
    }

    onModalOpenChange(false);
    onSelectGift(gift);
    toast.success(isReplacement ? "Your free gift has been updated!" : "Your free gift has been added!");
  };

  return (
    <>
      <AnimatePresence mode="wait">
        {eligibility.status === "progress" && (
          <FreebieProgressCard
            key="freebie-progress"
            eligibleCount={eligibility.eligibleCount}
            requiredQuantity={eligibility.requiredQuantity}
            remainingCount={eligibility.remainingCount}
            eligibleCategoryName={eligibility.eligibleCategoryName}
            eligibleCategorySlug={eligibility.eligibleCategorySlug}
          />
        )}

        {eligibility.status === "unlocked" && (
          <FreebieUnlockedCard
            key="freebie-unlocked"
            eligibleCount={eligibility.eligibleCount}
            requiredQuantity={eligibility.requiredQuantity}
            onChooseGift={() => onModalOpenChange(true)}
            celebrationKey={celebrationKey}
          />
        )}
      </AnimatePresence>

      <FreebieSelectionModal
        open={modalOpen}
        onOpenChange={onModalOpenChange}
        products={rewardProducts}
        isLoading={isProductsLoading}
        isError={isProductsError}
        onRetry={() => refetchProducts()}
        currentSelection={eligibility.selectedGift}
        onConfirmGift={handleConfirmGift}
      />

      {/* Flying thumbnail transition on gift selection */}
      <AnimatePresence>
        {flyingThumb && (
          <motion.img
            src={flyingThumb.image || "/fallback-image.jpg"}
            alt=""
            aria-hidden="true"
            initial={{
              position: "fixed",
              left: flyingThumb.fromX - 40,
              top: flyingThumb.fromY - 40,
              width: 80,
              height: 80,
              opacity: 0.95,
              scale: 1,
              borderRadius: 16,
              zIndex: 100,
              pointerEvents: "none",
              objectFit: "cover",
              boxShadow: "0 16px 36px -12px rgba(84, 54, 34, 0.35)",
            }}
            animate={{
              left: flyingThumb.toX - 40,
              top: flyingThumb.toY - 40,
              scale: 0.35,
              opacity: 0,
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
          />
        )}
      </AnimatePresence>
    </>
  );
}
