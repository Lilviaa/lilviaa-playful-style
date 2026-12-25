import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Gift,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { Product } from "@/lib/products";
import { formatINR } from "@/lib/cart";
import { cn, getOptimizedImageUrl } from "@/lib/utils";
import {
  getVariantRemainingStock,
  type AddFreebieGiftInput,
  type SelectedFreebie,
} from "@/lib/freebies";

interface FreebieQuickViewProps {
  product: Product;
  selectedGifts: SelectedFreebie[];
  replacingGift: SelectedFreebie | null;
  remainingFreebies: number;
  allowDuplicateFreebies: boolean;
  isDesktop: boolean;
  onBack: () => void;
  onConfirm: (
    gift: AddFreebieGiftInput,
    variantStock: number,
    sourceRect: DOMRect | null,
  ) => Promise<void> | void;
}

export function FreebieQuickView({
  product,
  selectedGifts,
  replacingGift,
  remainingFreebies,
  allowDuplicateFreebies,
  isDesktop,
  onBack,
  onConfirm,
}: FreebieQuickViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const mainImgRef = useRef<HTMLImageElement | null>(null);
  const pointerStartXRef = useRef<number | null>(null);

  const gallery = useMemo(() => {
    const raw = product.gallery?.filter(Boolean) ?? [];
    if (raw.length > 0) return raw;
    if (product.image) return [product.image];
    return ["/fallback-image.jpg"];
  }, [product.gallery, product.image]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [confirmState, setConfirmState] = useState<"idle" | "added">("idle");

  useEffect(() => {
    setActiveIndex(0);
    setConfirmState("idle");
  }, [product.id]);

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

  // Require deliberate size choice when multiple sizes exist, except pre-select when replacing same product
  const [selectedSize, setSelectedSize] = useState<string>(() => {
    if (replacingGift && replacingGift.slug === product.slug) {
      const opt = sizeOptions.find(
        (o) => o.size === replacingGift.size && o.remainingStock > 0,
      );
      if (opt) return opt.size;
    }
    if (sizeOptions.length === 1 && sizeOptions[0].remainingStock > 0) {
      return sizeOptions[0].size;
    }
    return "";
  });

  useEffect(() => {
    if (replacingGift && replacingGift.slug === product.slug) {
      const opt = sizeOptions.find(
        (o) => o.size === replacingGift.size && o.remainingStock > 0,
      );
      if (opt) {
        setSelectedSize(opt.size);
        return;
      }
    }
    if (sizeOptions.length === 1 && sizeOptions[0].remainingStock > 0) {
      setSelectedSize(sizeOptions[0].size);
    } else {
      setSelectedSize("");
    }
  }, [product.id, replacingGift, product.slug, sizeOptions]);

  const activeOpt = sizeOptions.find((o) => o.size === selectedSize);
  const totalRemainingStock = sizeOptions.reduce((sum, o) => sum + o.remainingStock, 0);
  const isOutOfStock =
    sizeOptions.length > 0 ? totalRemainingStock <= 0 : (product.stock ?? 0) <= 0;
  const blockedByDuplicate =
    !allowDuplicateFreebies &&
    selectedGifts.some((g) => g.id !== replacingGift?.id && g.productId === product.id);
  const canSelectSlot = Boolean(replacingGift) || remainingFreebies > 0;
  const requiresSize = sizeOptions.length > 0;
  const isSizeSelected = !requiresSize || Boolean(activeOpt && activeOpt.remainingStock > 0);
  const canConfirm =
    !isOutOfStock && !blockedByDuplicate && canSelectSlot && isSizeSelected && confirmState === "idle";

  const displayPrice = activeOpt?.priceOverride ?? product.compareAt ?? product.price;
  const activeStock = activeOpt ? activeOpt.remainingStock : totalRemainingStock;

  const goPrev = () => setActiveIndex((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
  const goNext = () => setActiveIndex((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));

  const handleTouchStart = (e: React.TouchEvent) => {
    pointerStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (pointerStartXRef.current === null || gallery.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? pointerStartXRef.current;
    const diff = endX - pointerStartXRef.current;
    pointerStartXRef.current = null;
    if (diff > 45) goPrev();
    else if (diff < -45) goNext();
  };

  const handleConfirmClick = async () => {
    if (!canConfirm) return;
    const rect = mainImgRef.current?.getBoundingClientRect() ?? null;
    setConfirmState("added");

    // Brief checkmark confirmation feedback before closing/flying
    await new Promise((resolve) => setTimeout(resolve, prefersReducedMotion ? 100 : 280));

    await onConfirm(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        variantId: activeOpt?.variantId || product.id,
        size: selectedSize || "Standard",
        image: gallery[activeIndex] || product.image || "",
        originalPrice: displayPrice,
        categorySlug: product.category || "freebies",
        maxQty: activeOpt?.totalStock ?? Math.max(0, product.stock ?? 0),
      },
      activeOpt?.totalStock ?? Math.max(0, product.stock ?? 0),
      rect,
    );
  };

  const galleryBlock = (
    <div className="space-y-3">
      <div
        className={cn(
          "relative overflow-hidden rounded-3xl bg-sand/40",
          isDesktop ? "aspect-[4/4.6]" : "aspect-[4/3.1] max-h-[245px]",
        )}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.img
            key={gallery[activeIndex]}
            ref={mainImgRef}
            src={getOptimizedImageUrl(gallery[activeIndex], 800, 82)}
            alt={`${product.name} image ${activeIndex + 1}`}
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
            onClick={() => setFullscreenOpen(true)}
            className="h-full w-full cursor-zoom-in object-cover"
            onError={(e) => {
              const img = e.currentTarget;
              const raw = gallery[activeIndex];
              if (raw && img.src !== raw) img.src = raw;
            }}
          />
        </AnimatePresence>

        {/* FREE badge */}
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-cocoa shadow-sm">
          <Gift className="h-3 w-3" />
          FREE
        </span>

        {/* Fullscreen preview button */}
        <button
          type="button"
          onClick={() => setFullscreenOpen(true)}
          aria-label="Preview fullscreen image"
          className="absolute right-3 top-3 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-card/90 text-cocoa shadow-sm backdrop-blur-sm transition-transform hover:scale-105"
        >
          <Maximize2 className="h-4 w-4" />
        </button>

        {/* Gallery arrows */}
        {gallery.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous image"
              className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-card/85 text-cocoa shadow-sm backdrop-blur-sm transition-transform hover:scale-105"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next image"
              className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-card/85 text-cocoa shadow-sm backdrop-blur-sm transition-transform hover:scale-105"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            {/* Position dots */}
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-cocoa/35 px-2.5 py-1 backdrop-blur-sm">
              {gallery.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`View image ${idx + 1}`}
                  className={cn(
                    "h-2 cursor-pointer rounded-full transition-all",
                    idx === activeIndex ? "w-5 bg-cream" : "w-2 bg-cream/55",
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Thumbnails */}
      {gallery.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {gallery.map((src, idx) => (
            <button
              key={`${src}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={cn(
                "h-16 w-16 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 bg-sand/40 transition-all",
                idx === activeIndex ? "border-primary shadow-sm" : "border-transparent opacity-70 hover:opacity-100",
              )}
              aria-label={`Thumbnail ${idx + 1}`}
            >
              <img
                src={getOptimizedImageUrl(src, 140, 75)}
                alt=""
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const detailsBlock = (
    <div className="flex flex-col space-y-4">
      <div>
        <h3 className="font-display text-2xl font-semibold leading-tight text-cocoa">
          {product.name}
        </h3>
        <div className="mt-2 flex flex-wrap items-center gap-2.5">
          {displayPrice > 0 && (
            <span className="text-base font-medium text-muted-foreground line-through">
              {formatINR(displayPrice)}
            </span>
          )}
          <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-0.5 text-sm font-extrabold text-emerald-700">
            FREE – ₹0
          </span>
        </div>
      </div>

      {product.description && (
        <p className="text-sm leading-relaxed text-cocoa/75">{product.description}</p>
      )}

      {/* Size Chips */}
      {sizeOptions.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-cocoa">
              Select Size
            </p>
            {!selectedSize && !isOutOfStock && (
              <span className="text-[11px] font-semibold text-primary">Required</span>
            )}
          </div>
          <div
            className="flex flex-wrap gap-2"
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
                    "relative inline-flex min-h-[44px] min-w-[74px] cursor-pointer items-center justify-center gap-1.5 rounded-full border-2 px-4 text-xs font-bold transition-all",
                    active
                      ? "border-primary bg-primary/12 text-primary shadow-sm"
                      : disabled
                        ? "cursor-not-allowed border-border/50 bg-sand/50 text-muted-foreground line-through opacity-60"
                        : "border-border bg-card text-cocoa hover:border-primary/50",
                  )}
                >
                  {active && <Check className="h-3.5 w-3.5 stroke-[2.8]" />}
                  <span>{opt.size}</span>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {/* Stock Availability */}
      <p
        className={cn(
          "text-xs font-bold",
          isOutOfStock || blockedByDuplicate
            ? "text-red-600"
            : activeOpt && activeOpt.remainingStock <= 3
              ? "text-amber-600"
              : "text-emerald-700",
        )}
      >
        {isOutOfStock
          ? "Currently out of stock"
          : blockedByDuplicate
            ? "This gift is already selected."
            : activeOpt
              ? activeOpt.remainingStock <= 3
                ? `Only ${activeOpt.remainingStock} left in ${activeOpt.size}`
                : `${activeOpt.size} is in stock and ready to add`
              : activeStock <= 3
                ? `Only ${activeStock} remaining across available sizes`
                : "In stock — choose a size to continue"}
      </p>

      {/* Desktop inline CTA */}
      {isDesktop && (
        <motion.button
          type="button"
          onClick={handleConfirmClick}
          disabled={!canConfirm}
          whileTap={canConfirm && !prefersReducedMotion ? { scale: 0.98 } : undefined}
          className={cn(
            "mt-2 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-bold shadow-pop transition-all disabled:cursor-not-allowed disabled:opacity-50",
            confirmState === "added"
              ? "bg-emerald-600 text-white"
              : "bg-primary text-primary-foreground hover:bg-primary/90",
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
          ) : !canSelectSlot ? (
            "All Gifts Selected"
          ) : replacingGift ? (
            "Replace Free Gift · ₹0"
          ) : (
            "Add Free Gift · ₹0"
          )}
        </motion.button>
      )}
    </div>
  );

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="flex h-full min-h-0 flex-col overflow-hidden"
    >
      {/* Back to grid bar */}
      <div className="mb-2.5 flex shrink-0 items-center">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-sand/70 px-3.5 text-xs font-bold text-cocoa transition-colors hover:bg-sand"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to gifts
        </button>
      </div>

      {/* Scrollable content */}
      <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4", isDesktop ? "grid grid-cols-[1.05fr_1fr] gap-6" : "space-y-3")}>
        {galleryBlock}
        {detailsBlock}
      </div>

      {/* Sticky mobile bottom CTA with safe area */}
      {!isDesktop && (
        <div className="shrink-0 -mx-4 border-t border-border/70 bg-cream/95 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+12px)] backdrop-blur-sm">
          <motion.button
            type="button"
            onClick={handleConfirmClick}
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
            ) : !canSelectSlot ? (
              "All Gifts Selected"
            ) : !isSizeSelected ? (
              "Select a Size"
            ) : replacingGift ? (
              "Replace Free Gift · ₹0"
            ) : (
              "Add Free Gift · ₹0"
            )}
          </motion.button>
        </div>
      )}

      {/* Fullscreen image preview with pinch-to-zoom & zoom toggle */}
      <AnimatePresence>
        {fullscreenOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label={`Fullscreen preview of ${product.name}`}
            className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-cocoa/95 p-4"
            onClick={() => {
              setFullscreenOpen(false);
              setZoomed(false);
            }}
          >
            <div className="mb-3 flex w-full max-w-2xl items-center justify-between text-cream">
              <span className="truncate text-sm font-semibold">{product.name}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomed((z) => !z);
                  }}
                  aria-label={zoomed ? "Zoom out" : "Zoom in"}
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-cream/15 text-cream hover:bg-cream/25"
                >
                  {zoomed ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenOpen(false);
                    setZoomed(false);
                  }}
                  aria-label="Close fullscreen preview"
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-cream/15 text-cream hover:bg-cream/25"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div
              className="relative max-h-[82dvh] w-full max-w-2xl overflow-auto rounded-2xl"
              style={{ touchAction: "pinch-zoom pan-x pan-y" }}
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={getOptimizedImageUrl(gallery[activeIndex], 1200, 90)}
                alt={product.name}
                onDoubleClick={() => setZoomed((z) => !z)}
                className={cn(
                  "mx-auto max-h-[80dvh] rounded-2xl object-contain transition-transform duration-300",
                  zoomed ? "scale-175 cursor-zoom-out" : "scale-100 cursor-zoom-in",
                )}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
