import { useMemo, useState } from "react";
import { Check, Gift, Loader2 } from "lucide-react";
import type { Product } from "@/lib/products";
import { formatINR } from "@/lib/cart";
import { cn, getOptimizedImageUrl } from "@/lib/utils";
import type { FreebieSelectedGift } from "@/lib/freebies";

interface FreebieProductCardProps {
  product: Product;
  currentSelection: FreebieSelectedGift | null;
  isConfirming: boolean;
  onSelectGift: (gift: FreebieSelectedGift, thumbnailRect: DOMRect | null) => void;
}

export function FreebieProductCard({
  product,
  currentSelection,
  isConfirming,
  onSelectGift,
}: FreebieProductCardProps) {
  const variants = useMemo(() => product.variants ?? [], [product.variants]);

  const initialSize = useMemo(() => {
    if (currentSelection && currentSelection.slug === product.slug) {
      const stillInStock = variants.find(
        (v) => v.size === currentSelection.size && v.stock > 0,
      );
      if (stillInStock) return stillInStock.size;
    }
    const firstAvailable = variants.find((v) => v.stock > 0);
    return firstAvailable?.size ?? variants[0]?.size ?? product.sizes?.[0] ?? "";
  }, [currentSelection, product.slug, product.sizes, variants]);

  const [selectedSize, setSelectedSize] = useState<string>(initialSize);

  const selectedVariant = useMemo(
    () => variants.find((v) => v.size === selectedSize),
    [variants, selectedSize],
  );

  const totalStock = useMemo(() => {
    if (variants.length > 0) {
      return variants.reduce((sum, v) => sum + Math.max(0, v.stock), 0);
    }
    return product.stock ?? 0;
  }, [variants, product.stock]);

  const selectedStock = selectedVariant ? Math.max(0, selectedVariant.stock) : totalStock;
  const isProductOutOfStock = totalStock <= 0;
  const requiresSize = variants.length > 0 || (product.sizes?.length ?? 0) > 0;
  const isSizeValid = !requiresSize || (Boolean(selectedSize) && selectedStock > 0);

  const isCurrentlySelected =
    Boolean(currentSelection) &&
    currentSelection?.slug === product.slug &&
    (!requiresSize || currentSelection?.size === selectedSize);

  const displayPrice = selectedVariant?.price_override ?? product.compareAt ?? product.price;

  const sizeOptions = useMemo(() => {
    if (variants.length > 0) {
      return variants.map((v) => ({
        size: v.size,
        stock: Math.max(0, v.stock),
        variantId: v.id,
      }));
    }
    return (product.sizes ?? []).map((s) => ({
      size: s,
      stock: totalStock,
      variantId: `${product.id}-${s}`,
    }));
  }, [variants, product.sizes, product.id, totalStock]);

  const handleConfirm = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isProductOutOfStock || !isSizeValid || isConfirming) return;
    const cardEl = e.currentTarget.closest("[data-freebie-card]");
    const imgEl = cardEl?.querySelector("[data-freebie-thumb]");
    const rect = imgEl instanceof HTMLElement ? imgEl.getBoundingClientRect() : null;

    const gift: FreebieSelectedGift = {
      productId: product.id,
      slug: product.slug,
      name: product.name,
      size: selectedSize || "Standard",
      variantId: selectedVariant?.id || product.id,
      image: product.image || "",
      originalPrice: displayPrice,
      categorySlug: product.category || "freebies",
      maxQty: 1,
      selectedAt: new Date().toISOString(),
    };

    onSelectGift(gift, rect);
  };

  return (
    <div
      data-freebie-card
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-all",
        isCurrentlySelected
          ? "border-primary ring-2 ring-primary/25 shadow-cute"
          : "border-border/70 hover:border-primary/40 hover:shadow-sm",
        isProductOutOfStock && "opacity-70",
      )}
    >
      {/* Thumbnail */}
      <div className="relative aspect-[4/4.5] overflow-hidden bg-sand/30">
        <img
          data-freebie-thumb
          src={product.image ? getOptimizedImageUrl(product.image, 400, 75) : "/fallback-image.jpg"}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
          onError={(e) => {
            const img = e.currentTarget;
            if (product.image && img.src !== product.image) img.src = product.image;
          }}
        />
        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cocoa shadow-sm">
          <Gift className="h-3 w-3" />
          FREE
        </span>
        {isCurrentlySelected && (
          <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground shadow-sm">
            <Check className="h-3 w-3" />
            Selected
          </span>
        )}
        {isProductOutOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-cream/70 backdrop-blur-[1px]">
            <span className="rounded-full bg-cocoa px-3 py-1 text-xs font-bold text-cream">
              Out of Stock
            </span>
          </div>
        )}
      </div>

      {/* Details */}
      <div className="flex flex-1 flex-col gap-2.5 p-3.5">
        <div>
          <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-cocoa sm:text-base">
            {product.name}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {displayPrice > 0 && (
              <span className="text-xs font-medium text-muted-foreground line-through">
                {formatINR(displayPrice)}
              </span>
            )}
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
              ₹0 FREE
            </span>
          </div>
        </div>

        {/* Size selection */}
        {sizeOptions.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Select Size
            </p>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Size for ${product.name}`}>
              {sizeOptions.map((opt) => {
                const disabled = opt.stock <= 0;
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
                      "min-h-[30px] rounded-full border px-2.5 py-1 text-[11px] font-bold transition-all",
                      active
                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                        : disabled
                          ? "cursor-not-allowed border-border/50 bg-sand/50 text-muted-foreground line-through opacity-60"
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

        {/* Stock indicator */}
        <p
          className={cn(
            "text-[11px] font-semibold",
            isProductOutOfStock || selectedStock <= 0
              ? "text-red-600"
              : selectedStock <= 3
                ? "text-amber-600"
                : "text-emerald-700",
          )}
        >
          {isProductOutOfStock
            ? "Currently out of stock"
            : selectedStock <= 0
              ? "Selected size out of stock"
              : selectedStock <= 3
                ? `Only ${selectedStock} left`
                : "In stock"}
        </p>

        {/* Confirm CTA */}
        <button
          type="button"
          onClick={handleConfirm}
          disabled={isProductOutOfStock || !isSizeValid || isConfirming}
          className={cn(
            "mt-auto flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50",
            isCurrentlySelected
              ? "border border-primary bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground"
              : "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
          )}
        >
          {isConfirming ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Adding gift...
            </>
          ) : isCurrentlySelected ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Keep Selected Gift
            </>
          ) : isProductOutOfStock ? (
            "Out of Stock"
          ) : (
            "Select Gift"
          )}
        </button>
      </div>
    </div>
  );
}
