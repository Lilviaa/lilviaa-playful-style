import { motion, useReducedMotion } from "framer-motion";
import { Gift, RefreshCw, Trash2 } from "lucide-react";
import { formatINR } from "@/lib/cart";
import { getOptimizedImageUrl } from "@/lib/utils";
import type { SelectedFreebie } from "@/lib/freebies";

interface FreebieCartItemProps {
  gift: SelectedFreebie;
  index?: number;
  totalCount?: number;
  isReplacing?: boolean;
  onChangeGift: (gift: SelectedFreebie) => void;
  onRemoveGift: (gift: SelectedFreebie) => void;
}

export function FreebieCartItem({
  gift,
  index = 0,
  totalCount = 1,
  isReplacing = false,
  onChangeGift,
  onRemoveGift,
}: FreebieCartItemProps) {
  const prefersReducedMotion = useReducedMotion();
  const label = totalCount > 1 ? `Free Gift ${index + 1}` : "Free Gift";

  return (
    <motion.li
      layout={!prefersReducedMotion}
      data-freebie-cart-item
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
      className={`flex w-full gap-3 sm:gap-4 rounded-3xl border bg-gradient-to-br from-mint/15 via-card to-blush/15 p-3.5 sm:p-4 shadow-cute transition-all ${
        isReplacing ? "border-primary ring-2 ring-primary/25" : "border-mint/80"
      }`}
    >
      <div className="relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-2xl bg-sand/40">
        <img
          src={gift.image ? getOptimizedImageUrl(gift.image, 200, 75) : "/fallback-image.jpg"}
          alt={gift.name}
          className="h-full w-full object-cover"
          onError={(e) => {
            const img = e.currentTarget;
            if (gift.image && img.src !== gift.image) img.src = gift.image;
          }}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-mint/65 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cocoa">
              <Gift className="h-3 w-3 text-primary" />
              {label}
            </span>
            <h3 className="truncate font-display text-base sm:text-lg text-cocoa">{gift.name}</h3>
            <p className="text-xs text-muted-foreground">Size {gift.size} · Qty 1</p>
          </div>
          <button
            type="button"
            onClick={() => onRemoveGift(gift)}
            className="flex shrink-0 cursor-pointer items-center gap-1 rounded-full p-1 text-xs font-bold text-red-500 transition-colors hover:bg-red-50 hover:text-red-600"
            aria-label={`Remove ${label} ${gift.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <button
              type="button"
              onClick={() => onChangeGift(gift)}
              className="inline-flex cursor-pointer items-center gap-1 text-primary transition-colors hover:text-primary/80 hover:underline"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Change Gift
            </button>
            <span className="text-border" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => onRemoveGift(gift)}
              className="cursor-pointer text-muted-foreground transition-colors hover:text-red-600 hover:underline"
            >
              Remove
            </button>
          </div>

          <div className="flex items-baseline gap-2">
            {gift.originalPrice > 0 && (
              <span className="text-xs font-medium text-muted-foreground line-through">
                {formatINR(gift.originalPrice)}
              </span>
            )}
            <span className="text-sm font-bold text-emerald-700">FREE – ₹0</span>
          </div>
        </div>
      </div>
    </motion.li>
  );
}
