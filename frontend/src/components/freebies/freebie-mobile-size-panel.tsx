import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Gift, Maximize2 } from "lucide-react";
import type { Product } from "@/lib/products";
import { cn, FALLBACK_IMAGE_URL, getOptimizedImageUrl, handleImageFallback } from "@/lib/utils";
import {
  getVariantRemainingStock,
  type AddFreebieGiftInput,
  type SelectedFreebie,
} from "@/lib/freebies";
import { FreebieImageViewer } from "./freebie-image-viewer";

interface FreebieMobileSizePanelProps {
  product: Product;
  selectedGifts: SelectedFreebie[];
  replacingGift: SelectedFreebie | null;
  remainingFreebies: number;
  allowDuplicateFreebies: boolean;
  onCancel: () => void;
  onConfirm: (
    gift: AddFreebieGiftInput,
    variantStock: number,
    sourceRect: DOMRect | null,
  ) => Promise<void> | void;
}

/**
 * Compact mobile-only size selection panel shown inside the existing Freebies bottom sheet.
 * Deliberately minimal: single product image, name, FREE · ₹0 badge, size chips,
 * Add Free Gift button, and Cancel button — fits cleanly without scrolling.
 */
export function FreebieMobileSizePanel({
  product,
  selectedGifts,
  replacingGift,
  remainingFreebies,
  allowDuplicateFreebies,
  onCancel,
  onConfirm,
}: FreebieMobileSizePanelProps) {
  const prefersReducedMotion = useReducedMotion();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [confirmState, setConfirmState] = useState<"idle" | "added">("idle");
  const [viewerOpen, setViewerOpen] = useState(false);

  const gallery = useMemo(() => {
    const raw = product.gallery?.filter(Boolean) ?? [];
    if (raw.length > 0) return raw;
    if (product.image) return [product.image];
    return [FALLBACK_IMAGE_URL];
  }, [product.gallery, product.image]);

  const sizeOptions = useMemo(() => {
    const variants = product.variants ?? [];
    if (variants.length > 0) {
      return variants.map((v) => ({
        size: v.size,
        totalStock: Math.max(0, v.stock),
        remainingStock: getVariantRemainingStock(
          v.id,
          Math.max(0, v.stock),
          selectedGifts,
          replacingGift?.id ?? null,
        ),
        variantId: v.id,
        priceOverride: v.price_override,
      }));
    }
    const baseStock = Math.max(0, product.stock ?? 0);
    return (product.sizes ?? []).map((s) => ({
      size: s,
      totalStock: baseStock,
      remainingStock: getVariantRemainingStock(
        `${product.id}-${s}`,
        baseStock,
        selectedGifts,
        replacingGift?.id ?? null,
      ),
      variantId: `${product.id}-${s}`,
      priceOverride: null,
    }));
  }, [product, selectedGifts, replacingGift?.id]);

  const [selectedSize, setSelectedSize] = useState<string>(() => {
    if (replacingGift && replacingGift.slug === product.slug) {
      const match = sizeOptions.find(
        (o) => o.size === replacingGift.size && o.remainingStock > 0,
      );
      if (match) return match.size;
    }
    if (sizeOptions.length === 1 && sizeOptions[0].remainingStock > 0) {
      return sizeOptions[0].size;
    }
    return "";
  });

  useEffect(() => {
    setConfirmState("idle");
    if (replacingGift && replacingGift.slug === product.slug) {
      const match = sizeOptions.find(
        (o) => o.size === replacingGift.size && o.remainingStock > 0,
      );
      if (match) {
        setSelectedSize(match.size);
        return;
      }
    }
    if (sizeOptions.length === 1 && sizeOptions[0].remainingStock > 0) {
      setSelectedSize(sizeOptions[0].size);
    } else {
      setSelectedSize("");
    }
  }, [product.id, product.slug, replacingGift, sizeOptions]);

  const activeOpt = sizeOptions.find((o) => o.size === selectedSize);
  const totalRemainingStock = sizeOptions.reduce((sum, o) => sum + o.remainingStock, 0);
  const isOutOfStock =
    sizeOptions.length > 0 ? totalRemainingStock <= 0 : (product.stock ?? 0) <= 0;
  const blockedByDuplicate =
    !allowDuplicateFreebies &&
    selectedGifts.some((g) => g.id !== replacingGift?.id && g.productId === product.id);
  const canSelectSlot = Boolean(replacingGift) || remainingFreebies > 0;
  const requiresSize = sizeOptions.length > 0;
  const isSizeValid = !requiresSize || Boolean(activeOpt && activeOpt.remainingStock > 0);
  const canConfirm =
    !isOutOfStock && !blockedByDuplicate && canSelectSlot && isSizeValid && confirmState === "idle";

  const displayPrice = activeOpt?.priceOverride ?? product.compareAt ?? product.price;

  const handleConfirm = async () => {
    if (!canConfirm) return;
    const rect = imgRef.current?.getBoundingClientRect() ?? null;
    setConfirmState("added");
    await new Promise((resolve) => setTimeout(resolve, prefersReducedMotion ? 100 : 260));
    await onConfirm(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        variantId: activeOpt?.variantId || product.id,
        size: selectedSize || "Standard",
        image: product.image || "",
        originalPrice: displayPrice,
        categorySlug: product.category || "freebies",
        maxQty: activeOpt?.totalStock ?? Math.max(0, product.stock ?? 0),
      },
      activeOpt?.totalStock ?? Math.max(0, product.stock ?? 0),
      rect,
    );
  };

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col items-center px-1 pt-2 pb-[calc(env(safe-area-inset-bottom)+14px)] text-center"
    >
      {/* Single moderately sized tappable product image with top-right expand icon */}
      <button
        type="button"
        onClick={() => setViewerOpen(true)}
        aria-label={`View full image of ${product.name}`}
        className="group relative h-36 w-36 cursor-pointer overflow-hidden rounded-3xl border-2 border-card bg-sand/40 shadow-cute focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98] transition-transform"
      >
        <img
          ref={imgRef}
          src={product.image ? getOptimizedImageUrl(product.image, 360, 82) : FALLBACK_IMAGE_URL}
          alt={product.name}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          onError={(e) => handleImageFallback(e, product.image)}
        />
        <span
          aria-hidden="true"
          className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white shadow-sm backdrop-blur-sm transition-transform group-hover:scale-105"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </span>
      </button>

      {/* Fullscreen image preview viewer (returns cleanly to this exact size panel on close) */}
      <FreebieImageViewer
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        images={gallery}
        initialIndex={0}
        productName={product.name}
      />

      {/* Product name + FREE · ₹0 badge */}
      <h3 className="mt-3.5 line-clamp-2 max-w-[260px] font-display text-xl font-semibold leading-tight text-cocoa">
        {product.name}
      </h3>
      <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-mint/80 px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-cocoa">
        <Gift className="h-3 w-3 text-primary" />
        FREE · ₹0
      </span>

      {/* Size selection */}
      {sizeOptions.length > 0 && (
        <div className="mt-5 w-full space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-cocoa/80">
            Select your size
          </p>
          <div
            className="grid grid-cols-3 gap-2"
            role="radiogroup"
            aria-label={`Select size for ${product.name}`}
          >
            {sizeOptions.map((opt) => {
              const disabled = opt.remainingStock <= 0;
              const active = selectedSize === opt.size && !disabled;
              return (
                <motion.button
                  key={opt.size}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={disabled}
                  whileTap={disabled || prefersReducedMotion ? undefined : { scale: 0.94 }}
                  onClick={() => setSelectedSize(opt.size)}
                  className={cn(
                    "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1 rounded-2xl border-2 px-2 text-xs font-bold transition-all",
                    active
                      ? "border-primary bg-primary/12 text-primary shadow-sm"
                      : disabled
                        ? "cursor-not-allowed border-border/50 bg-sand/50 text-muted-foreground line-through opacity-55"
                        : "border-border bg-card text-cocoa hover:border-primary/50",
                  )}
                >
                  {active && <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.8]" />}
                  <span className="truncate">{opt.size}</span>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="mt-5 flex w-full flex-col gap-2">
        <motion.button
          type="button"
          onClick={handleConfirm}
          disabled={!canConfirm}
          whileTap={canConfirm && !prefersReducedMotion ? { scale: 0.98 } : undefined}
          className={cn(
            "flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-bold shadow-pop transition-all disabled:cursor-not-allowed disabled:opacity-50",
            confirmState === "added"
              ? "bg-emerald-600 text-white"
              : "bg-primary text-primary-foreground",
          )}
        >
          {confirmState === "added" ? (
            <>
              <Check className="h-4 w-4 stroke-[3]" />
              Added!
            </>
          ) : isOutOfStock ? (
            "Out of Stock"
          ) : blockedByDuplicate ? (
            "Already Selected"
          ) : replacingGift ? (
            "Replace Free Gift"
          ) : (
            "Add Free Gift"
          )}
        </motion.button>

        <button
          type="button"
          onClick={onCancel}
          className="flex min-h-[42px] w-full cursor-pointer items-center justify-center rounded-full text-xs font-bold text-muted-foreground transition-colors hover:bg-sand/60 hover:text-cocoa"
        >
          Cancel
        </button>
      </div>
    </motion.div>
  );
}
