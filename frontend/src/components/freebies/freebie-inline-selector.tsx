import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ChevronDown, ChevronUp, PackageOpen, RefreshCw, X } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import type { Product } from "@/lib/products";
import type { AddFreebieGiftInput, SelectedFreebie } from "@/lib/freebies";
import { FreebieProductCard } from "./freebie-product-card";
import { FreebieSizeSheet } from "./freebie-size-sheet";

const INITIAL_DESKTOP_COUNT = 6;

interface FreebieInlineSelectorProps {
  products: Product[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  selectedGifts: SelectedFreebie[];
  replacingGift: SelectedFreebie | null;
  onCancelReplace: () => void;
  remainingFreebies: number;
  allowDuplicateFreebies: boolean;
  confirmingSlug: string | null;
  onConfirmGift: (
    gift: AddFreebieGiftInput,
    variantStock: number,
    thumbnailRect: DOMRect | null,
  ) => void;
}

export function FreebieInlineSelector({
  products,
  isLoading,
  isError,
  onRetry,
  selectedGifts,
  replacingGift,
  onCancelReplace,
  remainingFreebies,
  allowDuplicateFreebies,
  confirmingSlug,
  onConfirmGift,
}: FreebieInlineSelectorProps) {
  const isMobile = useIsMobile();
  const prefersReducedMotion = useReducedMotion();
  const [showAllDesktop, setShowAllDesktop] = useState(false);
  const [mobileSheetProduct, setMobileSheetProduct] = useState<Product | null>(null);

  const visibleDesktopProducts = showAllDesktop
    ? products
    : products.slice(0, INITIAL_DESKTOP_COUNT);
  const hasMoreDesktop = products.length > INITIAL_DESKTOP_COUNT;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="min-w-0 overflow-hidden space-y-3 rounded-3xl border border-border/70 bg-card/70 p-4 shadow-cute sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-semibold text-cocoa">
            {replacingGift
              ? "Pick a replacement gift"
              : "Choose your free gift"}
          </h3>
          <p className="text-xs text-muted-foreground">
            {replacingGift
              ? `Replacing ${replacingGift.name} (${replacingGift.size}). Choose any available product and size.`
              : "Select your preferred product and size below — added at ₹0."}
          </p>
        </div>

        {replacingGift && (
          <button
            type="button"
            onClick={onCancelReplace}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-bold text-cocoa hover:bg-sand/60"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="space-y-2.5 rounded-2xl border border-border/60 bg-card p-3">
              <Skeleton className="aspect-[4/4.2] w-full rounded-xl" />
              <Skeleton className="h-4 w-3/4 rounded-md" />
              <Skeleton className="h-3 w-1/2 rounded-md" />
              <Skeleton className="h-9 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/70 px-6 py-10 text-center">
          <AlertCircle className="h-7 w-7 text-red-500" />
          <p className="mt-2 font-display text-base text-cocoa">Unable to load free gifts</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Please try again. You can still continue to checkout anytime.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={onRetry}
            className="mt-3 rounded-full border-border bg-card text-xs font-bold text-cocoa"
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Try Again
          </Button>
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-cream/60 px-6 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-butter/60 text-cocoa">
            <PackageOpen className="h-6 w-6" />
          </div>
          <p className="mt-3 font-display text-base text-cocoa">
            Free gifts are currently unavailable.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            You can continue shopping or proceed to checkout anytime.
          </p>
        </div>
      ) : isMobile ? (
        /* Mobile: compact horizontal scrollable carousel + bottom sheet for size selection */
        <>
          <div
            className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Available free gifts"
          >
            {products.map((product) => (
              <div key={product.id || product.slug} className="w-[172px] shrink-0 snap-start">
                <FreebieProductCard
                  product={product}
                  selectedGifts={selectedGifts}
                  replacingGift={replacingGift}
                  remainingFreebies={remainingFreebies}
                  allowDuplicateFreebies={allowDuplicateFreebies}
                  isConfirming={confirmingSlug === product.slug}
                  compactMobile
                  onSelectGift={onConfirmGift}
                  onOpenMobileSheet={(prod) => setMobileSheetProduct(prod)}
                />
              </div>
            ))}
          </div>

          <FreebieSizeSheet
            open={Boolean(mobileSheetProduct)}
            onOpenChange={(open) => {
              if (!open) setMobileSheetProduct(null);
            }}
            product={mobileSheetProduct}
            selectedGifts={selectedGifts}
            replacingGift={replacingGift}
            isConfirming={Boolean(mobileSheetProduct && confirmingSlug === mobileSheetProduct.slug)}
            onConfirm={(gift, variantStock) => {
              onConfirmGift(gift, variantStock, null);
              setMobileSheetProduct(null);
            }}
          />
        </>
      ) : (
        /* Desktop: clean responsive 3-column grid with View All toggle */
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {visibleDesktopProducts.map((product) => (
              <FreebieProductCard
                key={product.id || product.slug}
                product={product}
                selectedGifts={selectedGifts}
                replacingGift={replacingGift}
                remainingFreebies={remainingFreebies}
                allowDuplicateFreebies={allowDuplicateFreebies}
                isConfirming={confirmingSlug === product.slug}
                onSelectGift={onConfirmGift}
              />
            ))}
          </div>

          {hasMoreDesktop && (
            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => setShowAllDesktop((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-5 py-2 text-xs font-bold text-cocoa shadow-sm transition-colors hover:bg-sand/60"
              >
                {showAllDesktop ? (
                  <>
                    Show Less <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    View All ({products.length} gifts) <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
