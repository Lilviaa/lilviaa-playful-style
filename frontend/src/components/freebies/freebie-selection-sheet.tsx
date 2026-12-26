import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Check, Eye, Gift, PackageOpen, RefreshCw, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import type { Product } from "@/lib/products";
import { formatINR } from "@/lib/cart";
import { cn, FALLBACK_IMAGE_URL, getOptimizedImageUrl, handleImageFallback } from "@/lib/utils";
import {
  getVariantRemainingStock,
  type AddFreebieGiftInput,
  type SelectedFreebie,
} from "@/lib/freebies";
import { FreebieQuickView } from "./freebie-quick-view";
import { FreebieMobileSizePanel } from "./freebie-mobile-size-panel";

interface FreebieSelectionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  allowedFreebies: number;
  selectedGifts: SelectedFreebie[];
  replacingGift: SelectedFreebie | null;
  remainingFreebies: number;
  allowDuplicateFreebies: boolean;
  initialProduct?: Product | null;
  onConfirmGift: (
    gift: AddFreebieGiftInput,
    variantStock: number,
    sourceRect: DOMRect | null,
  ) => Promise<void> | void;
}

export function FreebieSelectionSheet({
  open,
  onOpenChange,
  products,
  isLoading,
  isError,
  onRetry,
  allowedFreebies,
  selectedGifts,
  replacingGift,
  remainingFreebies,
  allowDuplicateFreebies,
  initialProduct = null,
  onConfirmGift,
}: FreebieSelectionSheetProps) {
  const isMobile = useIsMobile();
  const prefersReducedMotion = useReducedMotion();
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(initialProduct);
  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTopRef = useRef(0);

  // Sync initial quick-view product whenever opened from a preview thumbnail
  useEffect(() => {
    if (open) {
      setQuickViewProduct(initialProduct);
      if (!initialProduct) {
        savedScrollTopRef.current = 0;
      }
    }
  }, [open, initialProduct]);

  const handleOpenQuickView = (product: Product) => {
    if (gridScrollRef.current) {
      savedScrollTopRef.current = gridScrollRef.current.scrollTop;
    }
    setQuickViewProduct(product);
  };

  const handleBackToGrid = () => {
    setQuickViewProduct(null);
    // Restore scroll position after grid remounts
    window.requestAnimationFrame(() => {
      if (gridScrollRef.current) {
        gridScrollRef.current.scrollTop = savedScrollTopRef.current;
      }
    });
  };

  const currentSlotNumber = replacingGift
    ? Math.max(1, selectedGifts.findIndex((g) => g.id === replacingGift.id) + 1)
    : Math.min(allowedFreebies, selectedGifts.length + 1);

  const slotBadge =
    allowedFreebies > 1 ? `Gift ${currentSlotNumber} of ${allowedFreebies}` : "Free Gift · ₹0";

  const renderGridContent = () => {
    if (isLoading) {
      return (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: isMobile ? 4 : 6 }).map((_, i) => (
            <div key={i} className="space-y-2.5 rounded-2xl border border-border/60 bg-card p-2.5">
              <Skeleton className="aspect-[4/4.4] w-full rounded-xl" />
              <Skeleton className="h-4 w-3/4 rounded-md" />
              <Skeleton className="h-3 w-1/2 rounded-md" />
              <Skeleton className="h-10 w-full rounded-full" />
            </div>
          ))}
        </div>
      );
    }

    if (isError) {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/70 px-6 py-12 text-center">
          <AlertCircle className="h-8 w-8 text-red-500" />
          <h3 className="mt-3 font-display text-lg text-cocoa">Unable to load free gifts</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Something went wrong. Please try again or continue to checkout.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={onRetry}
            className="mt-4 min-h-[44px] rounded-full border-border bg-card px-5 font-bold text-cocoa"
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Try Again
          </Button>
        </div>
      );
    }

    if (products.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/70 px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-butter/60 text-cocoa">
            <PackageOpen className="h-7 w-7" />
          </div>
          <h3 className="mt-4 font-display text-lg text-cocoa">
            Free gifts are currently unavailable.
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            You can still continue shopping or proceed to checkout.
          </p>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-2 gap-3 pb-4 md:grid-cols-3 lg:grid-cols-4">
        {products.map((product, idx) => {
          const variants = product.variants ?? [];
          const totalRemainingStock =
            variants.length > 0
              ? variants.reduce(
                  (sum, v) =>
                    sum +
                    getVariantRemainingStock(
                      v.id,
                      Math.max(0, v.stock),
                      selectedGifts,
                      replacingGift?.id ?? null,
                    ),
                  0,
                )
              : Math.max(0, product.stock ?? 0);
          const isOutOfStock = totalRemainingStock <= 0;
          const claimedCount = selectedGifts.filter((g) => g.productId === product.id).length;
          const blockedByDuplicate =
            !allowDuplicateFreebies &&
            selectedGifts.some((g) => g.id !== replacingGift?.id && g.productId === product.id);
          const isReplaceTarget = Boolean(replacingGift && replacingGift.slug === product.slug);
          const displayPrice = product.compareAt ?? product.price;

          return (
            <motion.div
              key={product.id || product.slug}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.28,
                delay: prefersReducedMotion ? 0 : Math.min(idx, 7) * 0.045,
                ease: [0.22, 1, 0.36, 1],
              }}
              className={cn(
                "group flex flex-col overflow-hidden rounded-2xl border-2 bg-card transition-all",
                isReplaceTarget || claimedCount > 0
                  ? "border-primary shadow-sm"
                  : "border-border/70 hover:border-primary/45 hover:shadow-cute",
                (isOutOfStock || blockedByDuplicate) && "opacity-70",
              )}
            >
              {/* Product Image (tapping opens Quick View) */}
              <div className="relative aspect-[4/4.4] overflow-hidden bg-sand/30">
                <button
                  type="button"
                  onClick={() => handleOpenQuickView(product)}
                  className="h-full w-full cursor-pointer text-left"
                  aria-label={`Quick view ${product.name}`}
                >
                  <img
                    src={product.image ? getOptimizedImageUrl(product.image, 360, 78) : FALLBACK_IMAGE_URL}
                    alt={product.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    onError={(e) => handleImageFallback(e, product.image)}
                  />
                </button>

                <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 text-[10px] font-extrabold uppercase text-cocoa shadow-sm">
                  <Gift className="h-2.5 w-2.5" />
                  FREE
                </span>

                {/* View icon (desktop only — removed on mobile per Phase 21) */}
                {!isMobile && (
                  <button
                    type="button"
                    onClick={() => handleOpenQuickView(product)}
                    aria-label={`View details for ${product.name}`}
                    className="absolute right-2 top-2 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-card/90 text-cocoa shadow-sm backdrop-blur-sm transition-transform hover:scale-105"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                )}

                {/* Animated checkmark for selected/claimed items */}
                {claimedCount > 0 && (
                  <motion.span
                    initial={prefersReducedMotion ? false : { scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 420, damping: 22 }}
                    className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground shadow-sm"
                  >
                    <Check className="h-3 w-3 stroke-[3]" />
                    {claimedCount > 1 ? `×${claimedCount}` : "Selected"}
                  </motion.span>
                )}

                {isOutOfStock && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-cream/65 backdrop-blur-[1px]">
                    <span className="rounded-full bg-cocoa px-2.5 py-1 text-[11px] font-bold text-cream">
                      Out of Stock
                    </span>
                  </div>
                )}
              </div>

              {/* Card Body */}
              <div className="flex flex-1 flex-col gap-1.5 p-2.5 sm:p-3">
                <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-cocoa">
                  {product.name}
                </h3>

                <div className="flex flex-wrap items-center gap-1.5">
                  {displayPrice > 0 && (
                    <span className="text-[11px] font-medium text-muted-foreground line-through">
                      {formatINR(displayPrice)}
                    </span>
                  )}
                  <span className="text-xs font-extrabold text-emerald-700">₹0</span>
                </div>

                <p
                  className={cn(
                    "text-[10px] font-semibold",
                    isOutOfStock
                      ? "text-red-600"
                      : totalRemainingStock <= 3
                        ? "text-amber-600"
                        : "text-emerald-700",
                  )}
                >
                  {isOutOfStock
                    ? "Out of stock"
                    : totalRemainingStock <= 3
                      ? `Only ${totalRemainingStock} left`
                      : "In stock"}
                </p>

                <button
                  type="button"
                  onClick={() => handleOpenQuickView(product)}
                  disabled={isOutOfStock && !isReplaceTarget}
                  className={cn(
                    "mt-auto flex min-h-[40px] w-full cursor-pointer items-center justify-center rounded-full text-xs font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50",
                    isReplaceTarget
                      ? "border border-primary bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground"
                      : "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
                  )}
                >
                  {isOutOfStock ? "Out of Stock" : blockedByDuplicate ? "View" : "Select"}
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>
    );
  };

  const innerContent = (
    <AnimatePresence mode="wait" initial={false}>
      {quickViewProduct ? (
        isMobile ? (
          <FreebieMobileSizePanel
            key={`msize-${quickViewProduct.id}`}
            product={quickViewProduct}
            selectedGifts={selectedGifts}
            replacingGift={replacingGift}
            remainingFreebies={remainingFreebies}
            allowDuplicateFreebies={allowDuplicateFreebies}
            onCancel={handleBackToGrid}
            onConfirm={onConfirmGift}
          />
        ) : (
          <FreebieQuickView
            key={`qv-${quickViewProduct.id}`}
            product={quickViewProduct}
            selectedGifts={selectedGifts}
            replacingGift={replacingGift}
            remainingFreebies={remainingFreebies}
            allowDuplicateFreebies={allowDuplicateFreebies}
            isDesktop
            onBack={handleBackToGrid}
            onConfirm={onConfirmGift}
          />
        )
      ) : (
        <motion.div
          key="gift-grid"
          ref={isMobile ? gridScrollRef : undefined}
          initial={prefersReducedMotion ? false : { opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -12 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
          className={isMobile ? "h-full overflow-y-auto overscroll-contain pr-0.5" : "pr-0.5"}
        >
          {renderGridContent()}
        </motion.div>
      )}
    </AnimatePresence>
  );

  // Mobile Bottom Sheet (<= 767px)
  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent
          onPointerDownOutside={(e) => {
            if ((e.target as HTMLElement | null)?.closest?.("[data-freebie-image-viewer]")) {
              e.preventDefault();
            }
          }}
          onInteractOutside={(e) => {
            if ((e.target as HTMLElement | null)?.closest?.("[data-freebie-image-viewer]")) {
              e.preventDefault();
            }
          }}
          onEscapeKeyDown={(e) => {
            if (document.querySelector("[data-freebie-image-viewer]")) {
              e.preventDefault();
            }
          }}
          className={cn(
            "flex max-h-[88dvh] flex-col overflow-hidden rounded-t-3xl border-border bg-cream px-4 pb-[env(safe-area-inset-bottom)]",
            quickViewProduct ? "h-auto" : "h-[88dvh]",
          )}
        >
          {/* Sticky header */}
          <DrawerHeader className="shrink-0 border-b border-border/60 px-0 pt-2.5 pb-3 text-left">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <DrawerTitle className="font-display text-xl font-semibold text-cocoa">
                  {replacingGift ? "Replace free gift" : "Choose your free gift"}
                </DrawerTitle>
                <DrawerDescription className="mt-0.5 text-xs font-bold text-primary">
                  {slotBadge}
                </DrawerDescription>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close gift selector"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-sand/80 text-cocoa transition-colors hover:bg-sand"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </DrawerHeader>

          {/* Scrollable grid body OR auto-sized compact size panel */}
          <div
            data-vaul-no-drag
            className={cn(
              quickViewProduct ? "shrink-0 pt-2" : "min-h-0 flex-1 overflow-hidden pt-3",
            )}
          >
            {innerContent}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  // Desktop Centered Modal (>= 768px)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onPointerDownOutside={(e) => {
          if ((e.target as HTMLElement | null)?.closest?.("[data-freebie-image-viewer]")) {
            e.preventDefault();
          }
        }}
        onInteractOutside={(e) => {
          if ((e.target as HTMLElement | null)?.closest?.("[data-freebie-image-viewer]")) {
            e.preventDefault();
          }
        }}
        onEscapeKeyDown={(e) => {
          if (document.querySelector("[data-freebie-image-viewer]")) {
            e.preventDefault();
          }
        }}
        className="!flex !flex-col gap-0 max-h-[88vh] max-w-4xl overflow-hidden rounded-3xl border-border bg-cream p-0 shadow-pop"
      >
        <DialogHeader className="shrink-0 border-b border-border/60 bg-gradient-to-r from-blush/20 via-cream to-mint/20 px-6 py-4 text-left">
          <div className="flex items-center justify-between gap-3 pr-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-card text-primary shadow-sm ring-1 ring-blush/50">
                <Gift className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="font-display text-2xl font-semibold text-cocoa">
                  {replacingGift ? "Replace free gift" : "Choose your free gift"}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs font-bold text-primary">
                  {slotBadge}
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div
          ref={!isMobile ? gridScrollRef : undefined}
          className="min-h-0 flex-1 max-h-[calc(88vh-88px)] overflow-y-auto overscroll-contain p-6"
        >
          {innerContent}
        </div>
      </DialogContent>
    </Dialog>
  );
}
