import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Gift, Sparkles } from "lucide-react";
import { FreebieCelebration } from "./freebie-celebration";

interface FreebieUnlockedCardProps {
  eligibleCount: number;
  requiredQuantity: number;
  onChooseGift: () => void;
  /** Pass a unique key per unlock event so the celebration plays once per unlock */
  celebrationKey: string;
}

const CELEBRATION_STORAGE_PREFIX = "lilviaa-freebie-celebrated:";

function hasCelebrated(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(`${CELEBRATION_STORAGE_PREFIX}${key}`) === "1";
  } catch {
    return false;
  }
}

function markCelebrated(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(`${CELEBRATION_STORAGE_PREFIX}${key}`, "1");
  } catch {
    // ignore storage errors
  }
}

export function clearFreebieCelebrationFlag(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(`${CELEBRATION_STORAGE_PREFIX}${key}`);
  } catch {
    // ignore storage errors
  }
}

export function FreebieUnlockedCard({
  eligibleCount,
  requiredQuantity,
  onChooseGift,
  celebrationKey,
}: FreebieUnlockedCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const [shouldCelebrate, setShouldCelebrate] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion) return;
    if (!hasCelebrated(celebrationKey)) {
      markCelebrated(celebrationKey);
      setShouldCelebrate(true);
      const timer = window.setTimeout(() => setShouldCelebrate(false), 1200);
      return () => window.clearTimeout(timer);
    }
  }, [celebrationKey, prefersReducedMotion]);

  const animateEntrance = shouldCelebrate && !prefersReducedMotion;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
      role="status"
      aria-live="polite"
      className="relative overflow-hidden rounded-3xl border border-mint/80 bg-gradient-to-br from-mint/25 via-cream to-blush/25 p-5 shadow-cute"
    >
      <FreebieCelebration active={shouldCelebrate} />

      <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <motion.div
            initial={animateEntrance ? { scale: 0.85, rotate: -6 } : false}
            animate={
              animateEntrance
                ? {
                    scale: [0.85, 1.12, 0.96, 1],
                    rotate: [-6, 8, -4, 0],
                  }
                : { scale: 1, rotate: 0 }
            }
            transition={{ duration: 0.55, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-card text-primary shadow-sm ring-2 ring-butter/70"
          >
            <Gift className="h-6 w-6" />
          </motion.div>

          <motion.div
            initial={animateEntrance ? { opacity: 0, y: 6 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: animateEntrance ? 0.25 : 0 }}
            className="min-w-0"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-mint/70 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-cocoa">
                <Sparkles className="h-3 w-3 text-primary" />
                Unlocked ({Math.min(eligibleCount, requiredQuantity)}/{requiredQuantity})
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-xl font-semibold leading-tight text-cocoa">
              You've unlocked a free gift!
            </h2>
            <p className="mt-0.5 text-sm text-cocoa/75">
              Choose your favourite freebie from our special collection.
            </p>
          </motion.div>
        </div>

        <motion.button
          type="button"
          onClick={onChooseGift}
          initial={animateEntrance ? { opacity: 0, scale: 0.94 } : false}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.35, delay: animateEntrance ? 0.35 : 0 }}
          className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground shadow-pop transition-transform hover:-translate-y-0.5 active:scale-[0.98]"
        >
          <Gift className="h-4 w-4" />
          Choose Your Free Gift
        </motion.button>
      </div>

      {/* Completed progress bar */}
      <div
        className="relative z-10 mt-4 h-2.5 w-full overflow-hidden rounded-full bg-card/90 ring-1 ring-border/50"
        role="progressbar"
        aria-valuenow={100}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Free gift unlocked"
      >
        <motion.div
          initial={animateEntrance ? { width: "50%" } : false}
          animate={{ width: "100%" }}
          transition={{ duration: animateEntrance ? 0.65 : 0, ease: [0.22, 1, 0.36, 1] }}
          className="h-full rounded-full bg-gradient-to-r from-mint via-butter to-primary"
        />
      </div>
    </motion.div>
  );
}
