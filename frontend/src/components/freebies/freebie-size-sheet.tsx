import { useEffect, useMemo, useState } from "react";
import { Gift, Loader2 } from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import type { Product } from "@/lib/products";
import { formatINR } from "@/lib/cart";
import { cn, FALLBACK_IMAGE_URL, getOptimizedImageUrl, handleImageFallback } from "@/lib/utils";
import {
  getVariantRemainingStock,
  type AddFreebieGiftInput,
  type SelectedFreebie,
} from "@/lib/freebies";

interface FreebieSizeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  selectedGifts: SelectedFreebie[];
  replacingGift: SelectedFreebie | null;
  isConfirming: boolean;
  onConfirm: (gift: AddFreebieGiftInput, variantStock: number) => void;
}

export function FreebieSizeSheet({
  open,
  onOpenChange,
  product,
  selectedGifts,
  replacingGift,
  isConfirming,
  onConfirm,
}: FreebieSizeSheetProps) {
  const sizeOptions = useMemo(() => {
    if (!product) return [];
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

  const [selectedSize, setSelectedSize] = useState("");

  useEffect(() => {
    if (!open || !product) return;
    if (replacingGift && replacingGift.slug === product.slug) {
      const current = sizeOptions.find(
        (o) => o.size === replacingGift.size && o.remainingStock > 0,
      );
      if (current) {
        setSelectedSize(current.size);
        return;
      }
    }
    const first = sizeOptions.find((o) => o.remainingStock > 0);
    setSelectedSize(first?.size ?? "");
  }, [open, product, sizeOptions, replacingGift]);

  if (!product) return null;

  const activeOpt = sizeOptions.find((o) => o.size === selectedSize);
  const displayPrice = activeOpt?.priceOverride ?? product.compareAt ?? product.price;
  const activeStock = activeOpt ? activeOpt.remainingStock : Math.max(0, product.stock ?? 0);
  const isValid = sizeOptions.length === 0 ? activeStock > 0 : Boolean(activeOpt && activeOpt.remainingStock > 0);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="rounded-t-3xl border-border bg-cream px-5 pb-7">
        <DrawerHeader className="px-0 pt-3 pb-3 text-left">
          <div className="flex items-center gap-3">
            <img
              src={product.image ? getOptimizedImageUrl(product.image, 160, 75) : FALLBACK_IMAGE_URL}
              alt={product.name}
              className="h-16 w-16 shrink-0 rounded-2xl bg-sand object-cover"
              onError={(e) => handleImageFallback(e, product.image)}
            />
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cocoa">
                <Gift className="h-2.5 w-2.5" /> FREE GIFT
              </span>
              <DrawerTitle className="mt-1 truncate font-display text-lg font-semibold text-cocoa">
                {product.name}
              </DrawerTitle>
              <DrawerDescription className="flex items-center gap-2 text-xs">
                {displayPrice > 0 && (
                  <span className="line-through text-muted-foreground">
                    {formatINR(displayPrice)}
                  </span>
                )}
                <span className="font-extrabold text-emerald-700">FREE – ₹0</span>
              </DrawerDescription>
            </div>
          </div>
        </DrawerHeader>

        {sizeOptions.length > 0 && (
          <div className="space-y-2.5 py-2">
            <p className="text-xs font-bold uppercase tracking-wider text-cocoa">
              Choose your size
            </p>
            <div
              className="flex flex-wrap gap-2"
              role="radiogroup"
              aria-label={`Choose size for ${product.name}`}
            >
              {sizeOptions.map((opt) => {
                const disabled = opt.remainingStock <= 0;
                const active = selectedSize === opt.size && !disabled;
                return (
                  <button
                    key={opt.size}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={disabled}
                    onClick={() => setSelectedSize(opt.size)}
                    className={cn(
                      "min-h-[40px] rounded-full border px-4 text-xs font-bold transition-all",
                      active
                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                        : disabled
                          ? "cursor-not-allowed border-border/50 bg-sand/50 text-muted-foreground line-through opacity-60"
                          : "border-border bg-card text-cocoa hover:border-primary/60",
                    )}
                  >
                    {opt.size}
                  </button>
                );
              })}
            </div>
            <p className="text-xs font-semibold text-muted-foreground">
              {activeStock <= 0
                ? "Please choose an available size."
                : activeStock <= 3
                  ? `Only ${activeStock} remaining in this size.`
                  : "In stock and ready to claim."}
            </p>
          </div>
        )}

        <button
          type="button"
          disabled={!isValid || isConfirming}
          onClick={() => {
            if (!isValid) return;
            onConfirm(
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
            );
          }}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-pop disabled:opacity-50"
        >
          {isConfirming ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Adding gift...
            </>
          ) : replacingGift ? (
            "Confirm Replacement Gift"
          ) : (
            "Add Free Gift"
          )}
        </button>
      </DrawerContent>
    </Drawer>
  );
}
