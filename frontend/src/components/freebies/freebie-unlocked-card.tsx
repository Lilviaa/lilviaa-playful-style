import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Gift, Sparkles, ArrowRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { FreebieCelebration } from "./freebie-celebration";

interface FreebieUnlockedCardProps {
  allowedFreebies: number;
  selectedFreebiesQuantity: number;
  remainingFreebies: number;
  remainderTowardNext: number;
  requiredQuantity: number;
  neededForNextGift: number;
  eligibleCategoryName: string;
  eligibleCategorySlug: string;
  celebrationTrigger: number;
  celebrationMessage: string | null;
  onToggleSelector?: () => void;
  selectorVisible?: boolean;
}

export function FreebieUnlockedCard({
  allowedFreebies,
  selectedFreebiesQuantity,
  remainingFreebies,
  remainderTowardNext,
  requiredQuantity,
  neededForNextGift,
  eligibleCategoryName,
  eligibleCategorySlug,
  celebrationTrigger,
  celebrationMessage,
  onToggleSelector,
  selectorVisible = true,
}: FreebieUnlockedCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const [showBurst, setShowBurst] = useState(false);

  useEffect(() => {
    if (celebrationTrigger <= 0 || prefersReducedMotion) return;
    setShowBurst(true);
    const timer = window.setTimeout(() => setShowBurst(false), 1150);
    return () => window.clearTimeout(timer);
  }, [celebrationTrigger, prefersReducedMotion]);

  const allSelected = remainingFreebies === 0 && allowedFreebies > 0;
  const giftWord = allowedFreebies === 1 ? "gift" : "gifts";
  const remainingWord = remainingFreebies === 1 ? "gift" : "gifts";

  const headline =
    allowedFreebies === 1
      ? "You've unlocked 1 free gift!"
      : `You've unlocked ${allowedFreebies} free gifts!`;

  const subtitle = allSelected
    ? "All your free gifts have been added!"
    : selectedFreebiesQuantity === 0 && allowedFreebies === 1
      ? "Choose your favourite free product and size below."
      : `Choose ${remainingFreebies} more free ${remainingWord}.`;

  const nextProgressPercent = Math.round((remainderTowardNext / requiredQuantity) * 100);

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
      role="status"
      aria-live="polite"
      className="relative overflow-hidden rounded-3xl border border-mint/80 bg-gradient-to-br from-mint/25 via-cream to-blush/25 p-5 shadow-cute"
    >
      <FreebieCelebration active={showBurst} />

      <div className="relative z-10 flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <motion.div
            key={`gift-icon-${celebrationTrigger}`}
            initial={!prefersReducedMotion && celebrationTrigger > 0 ? { scale: 0.85, rotate: -6 } : false}
            animate={
              !prefersReducedMotion && celebrationTrigger > 0
                ? { scale: [0.85, 1.14, 0.96, 1], rotate: [-6, 8, -4, 0] }
                : { scale: 1, rotate: 0 }
            }
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-card text-primary shadow-sm ring-2 ring-butter/70"
          >
            {allSelected ? (
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            ) : (
              <Gift className="h-6 w-6" />
            )}
          </motion.div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-mint/75 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cocoa">
                <Sparkles className="h-3 w-3 text-primary" />
                {celebrationMessage || (allSelected ? "Gifts Claimed" : "Free Gift Unlocked")}
              </span>

              {/* Animated selected gift counter */}
              <motion.span
                key={`counter-${selectedFreebiesQuantity}-${allowedFreebies}`}
                initial={prefersReducedMotion ? false : { scale: 0.9, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.25 }}
                className="inline-flex items-center rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-[11px] font-bold text-cocoa shadow-sm"
              >
                {selectedFreebiesQuantity} of {allowedFreebies} {giftWord} selected
              </motion.span>
            </div>

            <h2 className="mt-1.5 font-display text-xl font-semibold leading-tight text-cocoa">
              {headline}
            </h2>
            <p
              className={`mt-0.5 text-sm ${
                allSelected ? "font-semibold text-emerald-700" : "text-cocoa/75"
              }`}
            >
              {subtitle}
            </p>
          </div>
        </div>

        {onToggleSelector && allSelected && (
          <button
            type="button"
            onClick={onToggleSelector}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-card px-4 text-xs font-bold text-cocoa shadow-sm transition-colors hover:bg-sand/60"
          >
            {selectorVisible ? "Hide Gifts" : "Change / View Gifts"}
          </button>
        )}
      </div>

      {/* Progress toward next free gift when cart has an odd eligible quantity (e.g. 3, 5, 7) */}
      <AnimatePresence initial={false}>
        {remainderTowardNext > 0 && (
          <motion.div
            key="next-gift-progress"
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.3 }}
            className="relative z-10 mt-4 rounded-2xl border border-blush/50 bg-card/75 px-3.5 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="font-semibold text-cocoa">
                Add {neededForNextGift} more{" "}
                <span className="font-bold text-primary">{eligibleCategoryName}</span> to unlock
                another free gift.
              </p>
              <Link
                to="/shop"
                search={{ category: eligibleCategorySlug || undefined }}
                className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
              >
                Browse <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div
              className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sand"
              role="progressbar"
              aria-valuenow={nextProgressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Progress toward next free gift: ${remainderTowardNext} of ${requiredQuantity}`}
            >
              <motion.div
                initial={prefersReducedMotion ? false : { width: "0%" }}
                animate={{ width: `${nextProgressPercent}%` }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}
                className="h-full rounded-full bg-gradient-to-r from-primary to-butter"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
