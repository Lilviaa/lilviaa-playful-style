import { Link } from "@tanstack/react-router";
import { ArrowRight, Gift, PackageOpen, AlertCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/admin/products/status-badge";
import type { ProductWithDetails } from "@/lib/admin/products-api";
import { DEFAULT_FREEBIES_CATEGORY_SLUG } from "@/lib/freebies";
import { getOptimizedImageUrl } from "@/lib/utils";

interface FreebiesProductListProps {
  products: ProductWithDetails[];
  isLoading: boolean;
  isError: boolean;
  freebiesCategorySlug?: string;
}

export function FreebiesProductList({
  products,
  isLoading,
  isError,
  freebiesCategorySlug = DEFAULT_FREEBIES_CATEGORY_SLUG,
}: FreebiesProductListProps) {
  return (
    <Card className="rounded-3xl border-border/70 bg-card shadow-cute">
      <CardHeader className="flex flex-col gap-4 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-mint/40 text-cocoa">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="font-display text-xl text-cocoa">Available Freebies</CardTitle>
            <CardDescription className="text-muted-foreground">
              Products inside the dedicated Freebies category ({products.length} total).
            </CardDescription>
          </div>
        </div>

        <Button
          asChild
          variant="outline"
          className="h-10 shrink-0 rounded-full border-border bg-background px-5 font-bold text-cocoa shadow-sm hover:bg-sand/60"
        >
          <Link to="/admin/products" search={{ category: freebiesCategorySlug }}>
            Manage Products <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="space-y-3 rounded-2xl border border-border/60 p-3">
                <Skeleton className="aspect-[4/5] w-full rounded-xl" />
                <Skeleton className="h-4 w-3/4 rounded-md" />
                <Skeleton className="h-3 w-1/2 rounded-md" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/70 px-6 py-12 text-center">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <p className="mt-3 font-display text-lg text-cocoa">
              Could not load Freebies products
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Please verify your API connection and try refreshing the page.
            </p>
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-cream/60 px-6 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-butter/60 text-cocoa">
              <PackageOpen className="h-7 w-7" />
            </div>
            <h3 className="mt-4 font-display text-lg text-cocoa">No Freebies products yet</h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Assign products to the <strong className="text-cocoa">Freebies</strong> category in
              Product Management to make them available as Buy 2, Get 1 Free gifts.
            </p>
            <Button
              asChild
              className="mt-5 rounded-full bg-primary px-6 font-bold text-primary-foreground shadow-pop hover:bg-primary/90"
            >
              <Link to="/admin/products" search={{ category: freebiesCategorySlug }}>
                Go to Products <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => {
              const sortedImages = [...(product.images || [])].sort(
                (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
              );
              const imageUrl = sortedImages[0]?.url || "";
              const availableSizes = Array.from(
                new Set(
                  (product.variants || [])
                    .filter((v) => Math.max(0, (v.stock || 0) - (v.reserved_stock || 0)) > 0)
                    .map((v) => v.size),
                ),
              );
              const allSizes = Array.from(new Set((product.variants || []).map((v) => v.size)));
              const isInStock = product.total_stock > 0;
              const isAvailableForOffer = product.status === "published" && isInStock;

              return (
                <div
                  key={product.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-cream/40 transition-all hover:shadow-cute"
                >
                  <div className="relative aspect-[4/5] overflow-hidden bg-sand/40">
                    {imageUrl ? (
                      <img
                        src={getOptimizedImageUrl(imageUrl, 400, 75)}
                        alt={product.name}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.src !== imageUrl) img.src = imageUrl;
                        }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Gift className="h-8 w-8 opacity-40" />
                      </div>
                    )}
                    <div className="absolute left-2.5 top-2.5">
                      <StatusBadge status={product.status} />
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                    <div>
                      <h3 className="line-clamp-1 font-display text-base font-semibold text-cocoa">
                        {product.name}
                      </h3>
                      <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-muted-foreground">
                          Stock: <span className="text-cocoa">{product.total_stock}</span>
                        </span>
                        <Badge
                          className={
                            isAvailableForOffer
                              ? "border-none bg-emerald-100 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
                              : "border-none bg-rose-100 text-[10px] font-bold text-rose-700 hover:bg-rose-100"
                          }
                        >
                          {isAvailableForOffer
                            ? "Available"
                            : !isInStock
                              ? "Out of Stock"
                              : "Hidden"}
                        </Badge>
                      </div>
                    </div>

                    <div className="mt-auto space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Sizes
                      </p>
                      {allSizes.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {allSizes.map((size) => {
                            const inStock = availableSizes.includes(size);
                            return (
                              <span
                                key={size}
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  inStock
                                    ? "bg-card text-cocoa border border-border/70"
                                    : "bg-sand/60 text-muted-foreground line-through opacity-70"
                                }`}
                              >
                                {size}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">No sizes configured</p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
