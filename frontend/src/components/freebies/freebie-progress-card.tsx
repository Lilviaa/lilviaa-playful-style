import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Gift } from "lucide-react";

interface FreebieProgressCardProps {
  eligibleCount: number;
  requiredQuantity: number;
  remainingCount: number;
  eligibleCategoryName: string;
  eligibleCategorySlug: string;
}

export function FreebieProgressCard({
  eligibleCount,
  requiredQuantity,
  remainingCount,
  eligibleCategoryName,
  eligibleCategorySlug,
}: FreebieProgressCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const progressPercent = Math.min(100, Math.round((eligibleCount / requiredQuantity) * 100));

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
      role="status"
      aria-live="polite"
      className="rounded-3xl border border-blush/60 bg-gradient-to-br from-blush/20 via-cream to-butter/25 p-5 shadow-cute"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-card text-primary shadow-sm ring-1 ring-blush/50">
            <Gift className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold leading-tight text-cocoa">
                You're one step away from a free gift!
              </h2>
              <span className="inline-flex items-center rounded-full bg-butter/85 px-2.5 py-0.5 text-[11px] font-bold text-cocoa">
                {eligibleCount}/{requiredQuantity}
              </span>
            </div>
            <p className="mt-1 text-sm text-cocoa/75">
              Add {remainingCount} more product{remainingCount === 1 ? "" : "s"} from{" "}
              <span className="font-bold text-cocoa">{eligibleCategoryName}</span> to choose a free
              gift.
            </p>
          </div>
        </div>

        <Link
          to="/shop"
          search={{ category: eligibleCategorySlug || undefined }}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-primary/25 bg-card px-4 text-xs font-bold text-primary shadow-sm transition-colors hover:bg-primary hover:text-primary-foreground"
        >
          Browse {eligibleCategoryName}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Progress Bar */}
      <div
        className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-card/90 ring-1 ring-border/50"
        role="progressbar"
        aria-valuenow={progressPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Free gift progress: ${eligibleCount} of ${requiredQuantity} eligible items`}
      >
        <motion.div
          initial={prefersReducedMotion ? false : { width: "0%" }}
          animate={{ width: `${progressPercent}%` }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="h-full rounded-full bg-gradient-to-r from-primary via-blush to-primary"
        />
      </div>
    </motion.div>
  );
}
