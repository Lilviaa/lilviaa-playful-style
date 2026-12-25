import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CheckCircle2, Gift } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Product } from "@/lib/products";
import { getOptimizedImageUrl } from "@/lib/utils";
import { AnimatedGiftBox } from "./animated-gift-box";

interface FreebieCompactCardProps {
  mode: "progress" | "unlocked" | "all-claimed";
  eligibleQuantity: number;
  requiredQuantity: number;
  allowedFreebies: number;
  selectedFreebiesQuantity: number;
  remainingFreebies: number;
  remainderTowardNext: number;
  neededForNextGift: number;
  eligibleCategoryName: string;
  eligibleCategorySlug: string;
  previewProducts: Product[];
  animationKey: number;
  onOpenPicker: (initialProduct?: Product) => void;
}

export function FreebieCompactCard({
  mode,
  eligibleQuantity,
  requiredQuantity,
  allowedFreebies,
  selectedFreebiesQuantity,
  remainingFreebies,
  remainderTowardNext,
  neededForNextGift,
  eligibleCategoryName,
  eligibleCategorySlug,
  previewProducts,
  animationKey,
  onOpenPicker,
}: FreebieCompactCardProps) {
  const prefersReducedMotion = useReducedMotion();

  if (mode === "progress") {
    const progressPercent = Math.min(100, Math.round((eligibleQuantity / requiredQuantity) * 100));

    return (
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        role="status"
        aria-live="polite"
        className="rounded-3xl border border-blush/60 bg-gradient-to-br from-blush/20 via-cream to-butter/20 p-4 shadow-cute sm:p-5"
      >
        <div className="flex items-center gap-3.5">
          <AnimatedGiftBox isUnlocked={false} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold leading-snug text-cocoa sm:text-lg">
                You're 1 step away from a free gift!
              </h2>
              <span className="shrink-0 rounded-full bg-butter/90 px-2.5 py-0.5 text-[11px] font-bold text-cocoa">
                {eligibleQuantity}/{requiredQuantity}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-cocoa/75 sm:text-sm">
              Add {neededForNextGift} more{" "}
              <span className="font-bold text-cocoa">{eligibleCategoryName}</span> to unlock your
              free gift.
            </p>
          </div>
        </div>

        <div
          className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-card ring-1 ring-border/50"
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Free gift progress: ${eligibleQuantity} of ${requiredQuantity}`}
        >
          <motion.div
            initial={prefersReducedMotion ? false : { width: "0%" }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="h-full rounded-full bg-gradient-to-r from-primary to-blush"
          />
        </div>

        <Link
          to="/shop"
          search={{ category: eligibleCategorySlug || undefined }}
          className="mt-3.5 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-primary/25 bg-card px-4 text-xs font-bold text-primary shadow-sm transition-colors hover:bg-primary hover:text-primary-foreground sm:w-auto"
        >
          Browse {eligibleCategoryName}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </motion.section>
    );
  }

  const giftWord = allowedFreebies === 1 ? "gift" : "gifts";
  const allClaimed = mode === "all-claimed";

  const heading = allClaimed
    ? "All your free gifts have been added!"
    : allowedFreebies === 1
      ? "You've unlocked a free gift!"
      : `You've unlocked ${allowedFreebies} free gifts!`;

  const counterText = `${selectedFreebiesQuantity} of ${allowedFreebies} ${giftWord} selected`;
  const ctaLabel =
    selectedFreebiesQuantity > 0 && remainingFreebies > 0
      ? "Choose Next Free Gift"
      : "Choose My Free Gift";

  // Show up to 3 real product preview thumbnails (prefer in-stock products)
  const inStockPreviews = previewProducts.filter((p) => {
    const stock = p.variants?.length
      ? p.variants.reduce((sum, v) => sum + Math.max(0, v.stock), 0)
      : Math.max(0, p.stock ?? 0);
    return stock > 0;
  });
  const thumbSource = inStockPreviews.length > 0 ? inStockPreviews : previewProducts;
  const thumbs = thumbSource.slice(0, 3);
  const overflowCount = Math.max(0, previewProducts.length - thumbs.length);

  if (allClaimed) {
    return (
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.3 }}
        role="status"
        aria-live="polite"
        className="rounded-3xl border border-mint/80 bg-gradient-to-r from-mint/25 via-cream to-blush/20 px-4 py-3.5 shadow-cute"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold leading-tight text-cocoa sm:text-base">
                <span className="sm:hidden">All free gifts added!</span>
                <span className="hidden sm:inline">{heading}</span>
              </p>
              <p className="text-xs font-semibold text-emerald-700">{counterText}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenPicker()}
            className="min-h-[36px] shrink-0 cursor-pointer rounded-full border border-border bg-card px-3.5 text-xs font-bold text-cocoa shadow-sm transition-colors hover:bg-sand/60"
          >
            Browse
          </button>
        </div>

        {remainderTowardNext > 0 && (
          <div className="mt-3 flex items-center gap-3 border-t border-border/50 pt-2.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand">
              <motion.div
                initial={prefersReducedMotion ? false : { width: "0%" }}
                animate={{
                  width: `${Math.round((remainderTowardNext / requiredQuantity) * 100)}%`,
                }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.45 }}
                className="h-full rounded-full bg-gradient-to-r from-primary to-butter"
              />
            </div>
            <Link
              to="/shop"
              search={{ category: eligibleCategorySlug || undefined }}
              className="shrink-0 text-[11px] font-bold text-primary hover:underline"
            >
              +{neededForNextGift} {eligibleCategoryName} for next gift
            </Link>
          </div>
        )}
      </motion.div>
    );
  }

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
      role="status"
      aria-live="polite"
      className="relative overflow-visible rounded-3xl border border-blush/65 bg-gradient-to-br from-blush/25 via-cream to-mint/25 p-4 shadow-cute sm:p-5"
    >
      {/* Top row: animated gift box + heading + counter */}
      <div className="flex items-center gap-3.5">
        <AnimatedGiftBox isUnlocked animationKey={animationKey} size="md" />

        <div className="min-w-0 flex-1">
          <motion.h2
            key={`heading-${allowedFreebies}-${animationKey}`}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.3, delay: 0.15 }}
            className="font-display text-lg font-semibold leading-tight text-cocoa sm:text-xl"
          >
            {heading}
          </motion.h2>

          <motion.p
            key={`counter-${selectedFreebiesQuantity}-${allowedFreebies}`}
            initial={prefersReducedMotion ? false : { scale: 0.92, opacity: 0.6 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.25 }}
            className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-cocoa/75 sm:text-sm"
          >
            <Gift className="h-3.5 w-3.5 text-primary" />
            <span>{counterText}</span>
          </motion.p>
        </div>
      </div>

      {/* Progress fill from 50% -> 100% on unlock */}
      <div
        className="mt-3 h-2 w-full overflow-hidden rounded-full bg-card/90 ring-1 ring-border/40"
        aria-hidden="true"
      >
        <motion.div
          key={`progress-unlock-${animationKey}`}
          initial={prefersReducedMotion ? false : { width: "50%" }}
          animate={{ width: "100%" }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="h-full rounded-full bg-gradient-to-r from-mint via-butter to-primary"
        />
      </div>

      {/* 3 compact clickable product preview thumbnails */}
      {thumbs.length > 0 && (
        <div className="mt-4 flex items-center gap-2.5">
          {thumbs.map((product, idx) => (
            <motion.button
              key={product.id || product.slug}
              type="button"
              onClick={() => onOpenPicker(product)}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.28,
                delay: prefersReducedMotion ? 0 : 0.38 + idx * 0.08,
                ease: [0.22, 1, 0.36, 1],
              }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
              className="group relative aspect-square w-16 shrink-0 cursor-pointer overflow-hidden rounded-2xl border-2 border-card bg-sand/40 shadow-sm transition-transform hover:-translate-y-0.5 hover:border-primary/50 sm:w-[72px]"
              aria-label={`Preview free gift ${product.name}`}
            >
              <img
                src={product.image ? getOptimizedImageUrl(product.image, 160, 75) : "/fallback-image.jpg"}
                alt={product.name}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (product.image && img.src !== product.image) img.src = product.image;
                }}
              />
              <span className="absolute bottom-1 left-1 rounded-full bg-mint/95 px-1.5 py-0.5 text-[8px] font-extrabold uppercase text-cocoa">
                Free
              </span>
            </motion.button>
          ))}

          {overflowCount > 0 && (
            <motion.button
              type="button"
              onClick={() => onOpenPicker()}
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.25, delay: 0.62 }}
              className="flex aspect-square w-16 shrink-0 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-primary/40 bg-card/80 text-cocoa shadow-sm transition-colors hover:bg-card sm:w-[72px]"
              aria-label={`View ${overflowCount} more free gifts`}
            >
              <span className="font-display text-sm font-bold text-primary">+{overflowCount}</span>
              <span className="text-[10px] font-semibold text-muted-foreground">more</span>
            </motion.button>
          )}
        </div>
      )}

      {/* Full-width prominent brand pink CTA */}
      <motion.button
        type="button"
        onClick={() => onOpenPicker()}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.25, delay: prefersReducedMotion ? 0 : 0.52 }}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
        className="mt-4 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground shadow-pop transition-all hover:bg-primary/90 hover:-translate-y-0.5"
      >
        <span>{ctaLabel}</span>
        <ArrowRight className="h-4 w-4" />
      </motion.button>

      {/* Subtle mini progress toward the next free gift for odd quantities (3, 5, 7...) */}
      {remainderTowardNext > 0 && (
        <div className="mt-3 flex items-center justify-between gap-2 text-[11px] font-semibold text-cocoa/75">
          <span>
            Add {neededForNextGift} more {eligibleCategoryName} for another gift
          </span>
          <Link
            to="/shop"
            search={{ category: eligibleCategorySlug || undefined }}
            className="shrink-0 font-bold text-primary hover:underline"
          >
            Browse
          </Link>
        </div>
      )}
    </motion.section>
  );
}
