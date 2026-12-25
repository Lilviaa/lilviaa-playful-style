import { Gift, Loader2, CheckCircle2, AlertCircle, Lock } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Category } from "@/lib/categories-api";
import {
  DEFAULT_FREEBIES_CATEGORY_NAME,
  FREEBIES_REQUIRED_QUANTITY,
  FREEBIES_REWARD_QUANTITY,
} from "@/lib/freebies";

interface FreebiesSettingsProps {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  eligibleCategorySlug: string;
  onEligibleCategoryChange: (slug: string) => void;
  categories: Category[];
  isLoadingCategories: boolean;
  isDirty: boolean;
  isSaving: boolean;
  saveStatus: "idle" | "success" | "error";
  errorMessage?: string | null;
  onSave: () => void;
  mockDisabledInProd?: boolean;
}

export function FreebiesSettings({
  enabled,
  onEnabledChange,
  eligibleCategorySlug,
  onEligibleCategoryChange,
  categories,
  isLoadingCategories,
  isDirty,
  isSaving,
  saveStatus,
  errorMessage,
  onSave,
  mockDisabledInProd = false,
}: FreebiesSettingsProps) {
  return (
    <Card className="rounded-3xl border-border/70 bg-card shadow-cute">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="font-display text-xl text-cocoa">Offer Settings</CardTitle>
            <CardDescription className="text-muted-foreground">
              Configure the Buy 2, Get 1 Free reward rule for your storefront.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* A. Enable Freebies */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-border/70 bg-cream/60 p-4">
          <div className="space-y-0.5">
            <Label htmlFor="freebies-enable-toggle" className="text-sm font-bold text-cocoa">
              Enable Freebies
            </Label>
            <p className="text-xs text-muted-foreground">
              Turn the Buy 2, Get 1 Free offer on or off for eligible customer carts.
            </p>
          </div>
          <Switch
            id="freebies-enable-toggle"
            checked={enabled}
            onCheckedChange={onEnabledChange}
            disabled={isSaving || mockDisabledInProd}
            aria-label="Enable Freebies offer"
          />
        </div>

        {/* B. Eligible Category */}
        <div className="space-y-2">
          <Label htmlFor="freebies-eligible-category" className="text-sm font-bold text-cocoa">
            Eligible Category
          </Label>
          <p className="text-xs text-muted-foreground">
            Customers must add 2 items from this category to unlock a free gift. Freebies category is
            excluded automatically.
          </p>
          <Select
            value={eligibleCategorySlug || undefined}
            onValueChange={onEligibleCategoryChange}
            disabled={isSaving || isLoadingCategories || mockDisabledInProd || categories.length === 0}
          >
            <SelectTrigger
              id="freebies-eligible-category"
              className="h-11 rounded-xl border-border bg-background text-cocoa focus:ring-primary"
            >
              <SelectValue
                placeholder={
                  isLoadingCategories
                    ? "Loading categories..."
                    : categories.length === 0
                      ? "No regular categories available"
                      : "Select an eligible category"
                }
              />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-border bg-card">
              {categories.map((cat) => (
                <SelectItem key={cat.id} value={cat.slug}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* C, D, E. Read-only rule fields */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label
              htmlFor="freebies-required-qty"
              className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground"
            >
              <Lock className="h-3 w-3" /> Required Quantity
            </Label>
            <Input
              id="freebies-required-qty"
              value={String(FREEBIES_REQUIRED_QUANTITY)}
              readOnly
              disabled
              className="h-11 rounded-xl border-border/70 bg-sand/50 font-bold text-cocoa opacity-100"
            />
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="freebies-reward-category"
              className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground"
            >
              <Lock className="h-3 w-3" /> Reward Category
            </Label>
            <Input
              id="freebies-reward-category"
              value={DEFAULT_FREEBIES_CATEGORY_NAME}
              readOnly
              disabled
              className="h-11 rounded-xl border-border/70 bg-sand/50 font-bold text-cocoa opacity-100"
            />
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="freebies-reward-qty"
              className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground"
            >
              <Lock className="h-3 w-3" /> Free Product Quantity
            </Label>
            <Input
              id="freebies-reward-qty"
              value={String(FREEBIES_REWARD_QUANTITY)}
              readOnly
              disabled
              className="h-11 rounded-xl border-border/70 bg-sand/50 font-bold text-cocoa opacity-100"
            />
            <p className="text-[11px] leading-snug text-muted-foreground">
              Applies to every qualifying pair ({FREEBIES_REQUIRED_QUANTITY} eligible items).
            </p>
          </div>
        </div>

        {/* Status feedback */}
        {saveStatus === "success" && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>Freebies offer settings saved locally for development preview.</span>
          </div>
        )}

        {saveStatus === "error" && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMessage || "Unable to save settings. Please try again."}</span>
          </div>
        )}

        {/* F. Save Changes */}
        <div className="flex flex-col-reverse gap-3 border-t border-border/60 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {isDirty ? "You have unsaved changes." : "All settings are up to date."}
          </p>
          <Button
            type="button"
            onClick={onSave}
            disabled={isSaving || mockDisabledInProd || (!eligibleCategorySlug && enabled)}
            className="h-11 rounded-full bg-primary px-7 font-bold text-primary-foreground shadow-pop hover:bg-primary/90 disabled:opacity-60"
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Save Changes"
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
