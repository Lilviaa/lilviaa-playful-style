import { useState } from "react";
import { Gift, PackageOpen, RefreshCw, AlertCircle } from "lucide-react";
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
import type { AddFreebieGiftInput, SelectedFreebie } from "@/lib/freebies";
import { FreebieProductCard } from "./freebie-product-card";

interface FreebieSelectionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  selectedGifts: SelectedFreebie[];
  replacingGift?: SelectedFreebie | null;
  remainingFreebies: number;
  allowDuplicateFreebies?: boolean;
  onConfirmGift: (
    gift: AddFreebieGiftInput,
    variantStock: number,
    thumbnailRect: DOMRect | null,
  ) => Promise<void> | void;
}

/**
 * Reusable modal/bottom-sheet wrapper for selecting Freebies (kept alongside the
 * inline cart selector for optional "View All" or modal-driven selection flows).
 */
export function FreebieSelectionModal({
  open,
  onOpenChange,
  products,
  isLoading,
  isError,
  onRetry,
  selectedGifts,
  replacingGift = null,
  remainingFreebies,
  allowDuplicateFreebies = true,
  onConfirmGift,
}: FreebieSelectionModalProps) {
  const isMobile = useIsMobile();
  const [confirmingSlug, setConfirmingSlug] = useState<string | null>(null);

  const handleSelect = async (
    gift: AddFreebieGiftInput,
    variantStock: number,
    rect: DOMRect | null,
  ) => {
    setConfirmingSlug(gift.slug);
    try {
      await onConfirmGift(gift, variantStock, rect);
    } finally {
      setConfirmingSlug(null);
    }
  };

  const body = (
    <div className="space-y-4">
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-3 rounded-2xl border border-border/60 p-3">
              <Skeleton className="aspect-[4/4.2] w-full rounded-xl" />
              <Skeleton className="h-4 w-3/4 rounded-md" />
              <Skeleton className="h-3 w-1/3 rounded-md" />
              <Skeleton className="h-9 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/70 px-6 py-12 text-center">
          <AlertCircle className="h-8 w-8 text-red-500" />
          <h3 className="mt-3 font-display text-lg text-cocoa">Unable to load free gifts</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Something went wrong while fetching available rewards. You can still continue to
            checkout.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={onRetry}
            className="mt-4 rounded-full border-border bg-card font-bold text-cocoa"
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Try Again
          </Button>
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-cream/60 px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-butter/60 text-cocoa">
            <PackageOpen className="h-7 w-7" />
          </div>
          <h3 className="mt-4 font-display text-lg text-cocoa">
            Free gifts are currently unavailable.
          </h3>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <FreebieProductCard
              key={product.id || product.slug}
              product={product}
              selectedGifts={selectedGifts}
              replacingGift={replacingGift}
              remainingFreebies={remainingFreebies}
              allowDuplicateFreebies={allowDuplicateFreebies}
              isConfirming={confirmingSlug === product.slug}
              onSelectGift={handleSelect}
            />
          ))}
        </div>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[88vh] rounded-t-3xl border-border bg-cream px-4 pb-6">
          <DrawerHeader className="px-1 pt-3 pb-4 text-left">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blush/40 text-primary">
                <Gift className="h-4.5 w-4.5" />
              </div>
              <div>
                <DrawerTitle className="font-display text-xl font-semibold text-cocoa">
                  Choose Your Free Gifts
                </DrawerTitle>
                <DrawerDescription className="text-xs text-muted-foreground">
                  Select your favourite products and sizes for free.
                </DrawerDescription>
              </div>
            </div>
          </DrawerHeader>
          <div className="overflow-y-auto px-1 pb-2">{body}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-3xl overflow-hidden rounded-3xl border-border bg-cream p-0 shadow-pop">
        <DialogHeader className="border-b border-border/60 bg-gradient-to-r from-blush/20 via-cream to-mint/20 px-6 py-5 text-left">
          <div className="flex items-center gap-3 pr-6">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-card text-primary shadow-sm ring-1 ring-blush/50">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="font-display text-2xl font-semibold text-cocoa">
                Choose Your Free Gifts
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-sm text-muted-foreground">
                Select your favourite products and sizes for free.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="max-h-[68vh] overflow-y-auto p-6">{body}</div>
      </DialogContent>
    </Dialog>
  );
}
