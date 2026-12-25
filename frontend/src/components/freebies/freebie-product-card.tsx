import { useEffect, useMemo, useState } from "react";
import { Check, Gift, Loader2 } from "lucide-react";
import type { Product } from "@/lib/products";
import { formatINR } from "@/lib/cart";
import { cn, getOptimizedImageUrl } from "@/lib/utils";
import {
  getVariantRemainingStock,
  type AddFreebieGiftInput,
  type SelectedFreebie,
} from "@/lib/freebies";

interface FreebieProductCardProps {
  product: Product;
  selectedGifts: SelectedFreebie[];
  replacingGift: SelectedFreebie | null;
  remainingFreebies: number;
  allowDuplicateFreebies: boolean;
  isConfirming: boolean;
  compactMobile?: boolean;
  onSelectGift: (
    gift: AddFreebieGiftInput,
    variantStock: number,
    thumbnailRect: DOMRect | null,
  ) => void;
  onOpenMobileSheet?: (product: Product) => void;
}

export function FreebieProductCard({
  product,
  selectedGifts,
  replacingGift,
  remainingFreebies,
  allowDuplicateFreebies,
  isConfirming,
  compactMobile = false,
  onSelectGift,
  onOpenMobileSheet,
}: FreebieProductCardProps) {
  const variants = useMemo(() => product.variants ?? [], [product.variants]);

  const sizeOptions = useMemo(() => {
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
  }, [variants, product.sizes, product.id, product.stock, selectedGifts, replacingGift?.id]);

  const firstAvailableSize = useMemo(() => {
    if (replacingGift && replacingGift.slug === product.slug) {
      const currentOpt = sizeOptions.find(
        (opt) => opt.size === replacingGift.size && opt.remainingStock > 0,
      );
      if (currentOpt) return currentOpt.size;
    }
    return sizeOptions.find((opt) => opt.remainingStock > 0)?.size ?? sizeOptions[0]?.size ?? "";
  }, [replacingGift, product.slug, sizeOptions]);

  const [selectedSize, setSelectedSize] = useState<string>(firstAvailableSize);

  // Keep selectedSize valid if stock changes due to claiming another gift of the same variant
  useEffect(() => {
    const current = sizeOptions.find((opt) => opt.size === selectedSize);
    if (!current || current.remainingStock <= 0) {
      const fallback = sizeOptions.find((opt) => opt.remainingStock > 0);
      if (fallback && fallback.size !== selectedSize) {
        setSelectedSize(fallback.size);
      }
    }
  }, [sizeOptions, selectedSize]);

  const activeOpt = sizeOptions.find((opt) => opt.size === selectedSize);
  const totalRemainingStock = sizeOptions.reduce((sum, opt) => sum + opt.remainingStock, 0);
  const isProductOutOfStock = sizeOptions.length > 0 ? totalRemainingStock <= 0 : (product.stock ?? 0) <= 0;
  const activeStock = activeOpt ? activeOpt.remainingStock : Math.max(0, product.stock ?? 0);
  const requiresSize = sizeOptions.length > 0;
  const isSizeValid = !requiresSize || (Boolean(selectedSize) && activeStock > 0);

  const alreadyClaimedCount = selectedGifts.filter((g) => g.productId === product.id).length;
  const blockedByDuplicateRule =
    !allowDuplicateFreebies &&
    selectedGifts.some((g) => g.id !== replacingGift?.id && g.productId === product.id);
  const isCurrentReplaceTarget =
    Boolean(replacingGift) &&
    replacingGift?.slug === product.slug &&
    (!requiresSize || replacingGift?.size === selectedSize);

  const canSelectSlot = Boolean(replacingGift) || remainingFreebies > 0;
  const isDisabled =
    isProductOutOfStock ||
    !isSizeValid ||
    isConfirming ||
    blockedByDuplicateRule ||
    !canSelectSlot;

  const displayPrice = activeOpt?.priceOverride ?? product.compareAt ?? product.price;

  const handleConfirm = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (compactMobile && onOpenMobileSheet && !isProductOutOfStock && !blockedByDuplicateRule && canSelectSlot) {
      onOpenMobileSheet(product);
      return;
    }
    if (isDisabled) return;

    const cardEl = e.currentTarget.closest("[data-freebie-card]");
    const imgEl = cardEl?.querySelector("[data-freebie-thumb]");
    const rect = imgEl instanceof HTMLElement ? imgEl.getBoundingClientRect() : null;

    onSelectGift(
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
    <div
      data-freebie-card
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-all",
        isCurrentReplaceTarget || alreadyClaimedCount > 0
          ? "border-primary/70 ring-1 ring-primary/20 shadow-sm"
          : "border-border/70 hover:border-primary/40 hover:shadow-sm",
        (isProductOutOfStock || blockedByDuplicateRule) && "opacity-75",
      )}
    >
      {/* Thumbnail */}
      <div className="relative aspect-[4/4.2] overflow-hidden bg-sand/30">
        <img
          data-freebie-thumb
          src={product.image ? getOptimizedImageUrl(product.image, 360, 75) : "/fallback-image.jpg"}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
          onError={(e) => {
            const img = e.currentTarget;
            if (product.image && img.src !== product.image) img.src = product.image;
          }}
        />
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cocoa shadow-sm">
          <Gift className="h-2.5 w-2.5" />
          FREE
        </span>
        {alreadyClaimedCount > 0 && (
          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground shadow-sm">
            <Check className="h-2.5 w-2.5" />
            {alreadyClaimedCount > 1 ? `Added ×${alreadyClaimedCount}` : "Added"}
          </span>
        )}
        {isProductOutOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-cream/70 backdrop-blur-[1px]">
            <span className="rounded-full bg-cocoa px-2.5 py-1 text-[11px] font-bold text-cream">
              Out of Stock
            </span>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div>
          <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-cocoa">
            {product.name}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {displayPrice > 0 && (
              <span className="text-[11px] font-medium text-muted-foreground line-through">
                {formatINR(displayPrice)}
              </span>
            )}
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
              ₹0 FREE
            </span>
          </div>
        </div>

        {/* Inline size pills on desktop; compact summary on mobile (bottom sheet handles picking) */}
        {!compactMobile && sizeOptions.length > 0 && (
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Size
            </p>
            <div
              className="flex flex-wrap gap-1"
              role="radiogroup"
              aria-label={`Select size for ${product.name}`}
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
                      "min-h-[26px] rounded-full border px-2 py-0.5 text-[10px] font-bold transition-all",
                      active
                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                        : disabled
                          ? "cursor-not-allowed border-border/50 bg-sand/50 text-muted-foreground line-through opacity-55"
                          : "cursor-pointer border-border bg-background text-cocoa hover:border-primary/60",
                    )}
                  >
                    {opt.size}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {compactMobile && sizeOptions.length > 0 && (
          <p className="text-[11px] text-muted-foreground">
            {sizeOptions.filter((o) => o.remainingStock > 0).length} size
            {sizeOptions.filter((o) => o.remainingStock > 0).length === 1 ? "" : "s"} available
          </p>
        )}

        <p
          className={cn(
            "text-[10px] font-semibold",
            isProductOutOfStock || activeStock <= 0
              ? "text-red-600"
              : activeStock <= 3
                ? "text-amber-600"
                : "text-emerald-700",
          )}
        >
          {isProductOutOfStock
            ? "Out of stock"
            : blockedByDuplicateRule
              ? "Already selected"
              : activeStock <= 0
                ? "Size unavailable"
                : activeStock <= 3
                  ? `Only ${activeStock} left`
                  : "In stock"}
        </p>

        <button
          type="button"
          onClick={handleConfirm}
          disabled={
            compactMobile
              ? isProductOutOfStock || blockedByDuplicateRule || !canSelectSlot
              : isDisabled
          }
          className={cn(
            "mt-auto flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50",
            isCurrentReplaceTarget
              ? "border border-primary bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground"
              : "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
          )}
        >
          {isConfirming ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Adding...
            </>
          ) : isProductOutOfStock ? (
            "Out of Stock"
          ) : blockedByDuplicateRule ? (
            "Already Added"
          ) : !canSelectSlot ? (
            "All Gifts Selected"
          ) : replacingGift ? (
            isCurrentReplaceTarget ? "Keep Gift" : "Replace Gift"
          ) : compactMobile ? (
            "Select Size"
          ) : (
            "Select Gift"
          )}
        </button>
      </div>
    </div>
  );
}
