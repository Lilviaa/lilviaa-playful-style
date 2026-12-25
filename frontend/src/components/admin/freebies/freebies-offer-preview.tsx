import { Gift, Sparkles, CheckCircle2, PauseCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  DEFAULT_FREEBIES_CATEGORY_NAME,
  FREEBIES_REQUIRED_QUANTITY,
  FREEBIES_REWARD_QUANTITY,
} from "@/lib/freebies";

interface FreebiesOfferPreviewProps {
  enabled: boolean;
  eligibleCategoryName: string;
}

export function FreebiesOfferPreview({
  enabled,
  eligibleCategoryName,
}: FreebiesOfferPreviewProps) {
  const displayCategory = eligibleCategoryName || "selected category";

  return (
    <Card className="h-full rounded-3xl border-border/70 bg-card shadow-cute">
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="font-display text-xl text-cocoa">Offer Preview</CardTitle>
            <CardDescription className="text-muted-foreground">
              Live summary of what customers will experience in their cart.
            </CardDescription>
          </div>
          {enabled ? (
            <Badge className="shrink-0 gap-1 border-none bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100">
              <CheckCircle2 className="h-3.5 w-3.5" /> Active
            </Badge>
          ) : (
            <Badge className="shrink-0 gap-1 border-none bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100">
              <PauseCircle className="h-3.5 w-3.5" /> Paused
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Highlighted rule sentence */}
        <div className="rounded-2xl border border-blush/60 bg-gradient-to-br from-blush/20 via-cream to-mint/20 p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            Buy {FREEBIES_REQUIRED_QUANTITY}, Get {FREEBIES_REWARD_QUANTITY} Free
          </div>
          <p className="mt-2 font-display text-lg leading-snug text-cocoa">
            Buy any {FREEBIES_REQUIRED_QUANTITY} products from{" "}
            <span className="text-primary underline decoration-butter decoration-4 underline-offset-4">
              {displayCategory}
            </span>{" "}
            and choose {FREEBIES_REWARD_QUANTITY} free product from{" "}
            <span className="font-semibold text-cocoa">{DEFAULT_FREEBIES_CATEGORY_NAME}</span>.
            Every additional {FREEBIES_REQUIRED_QUANTITY} eligible products unlock another free
            gift.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {[
              { buy: 2, get: 1 },
              { buy: 4, get: 2 },
              { buy: 6, get: 3 },
            ].map((tier) => (
              <span
                key={tier.buy}
                className="inline-flex items-center rounded-full border border-border/70 bg-card/90 px-3 py-1 text-xs font-bold text-cocoa shadow-sm"
              >
                Buy {tier.buy} → Get {tier.get} Free
              </span>
            ))}
          </div>
        </div>

        {/* Mini storefront card mockup */}
        <div
          className={`rounded-2xl border border-border/70 bg-cream/70 p-4 transition-opacity ${
            enabled ? "opacity-100" : "opacity-55"
          }`}
        >
          <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Cart Progress Preview
          </p>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blush/40 text-primary">
              <Gift className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-cocoa">
                You're one step away from a free gift!
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Add 1 more {displayCategory} to unlock your free gift.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-butter/80 px-2.5 py-0.5 text-xs font-bold text-cocoa">
              1/2
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-sand">
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-primary to-blush" />
          </div>
        </div>

        {!enabled && (
          <p className="text-xs text-muted-foreground">
            The offer is currently disabled. Enable it above to show the reward banner to eligible
            shoppers in development.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
