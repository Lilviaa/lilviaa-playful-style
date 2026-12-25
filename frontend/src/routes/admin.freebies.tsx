import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Info } from "lucide-react";
import { useCategories } from "@/lib/categories-api";
import { useProducts as useAdminProducts } from "@/lib/admin/products-api";
import { FreebiesSettings } from "@/components/admin/freebies/freebies-settings";
import { FreebiesOfferPreview } from "@/components/admin/freebies/freebies-offer-preview";
import { FreebiesProductList } from "@/components/admin/freebies/freebies-product-list";
import {
  DEFAULT_FREEBIES_CATEGORY_SLUG,
  IS_FREEBIES_MOCK_ENABLED,
  MOCK_FREEBIES_CATEGORY_FALLBACK,
  filterOnlyFreebiesProducts,
  filterOutFreebiesCategories,
  findFreebiesCategory,
  normalizeCategoryToken,
  useFreebiesSettings,
  useSaveFreebiesSettings,
} from "@/lib/freebies";

export const Route = createFileRoute("/admin/freebies")({
  head: () => ({
    meta: [
      { title: "Freebies — Lil Viaa Admin" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminFreebiesPage,
});

function AdminFreebiesPage() {
  const { data: dbCategories = [], isLoading: isLoadingCategories } = useCategories();
  const {
    data: adminProducts = [],
    isLoading: isLoadingProducts,
    isError: isProductsError,
  } = useAdminProducts();
  const { data: savedSettings } = useFreebiesSettings();
  const saveMutation = useSaveFreebiesSettings();

  const freebiesCategory = useMemo(
    () => findFreebiesCategory(dbCategories) ?? MOCK_FREEBIES_CATEGORY_FALLBACK,
    [dbCategories],
  );
  const usingMockCategoryFallback = useMemo(
    () => !findFreebiesCategory(dbCategories),
    [dbCategories],
  );

  // Exclude Freebies from eligible category selector
  const eligibleCategories = useMemo(
    () => filterOutFreebiesCategories(dbCategories, freebiesCategory?.id),
    [dbCategories, freebiesCategory?.id],
  );

  const freebiesProducts = useMemo(
    () => filterOnlyFreebiesProducts(adminProducts, usingMockCategoryFallback ? null : freebiesCategory.id),
    [adminProducts, freebiesCategory.id, usingMockCategoryFallback],
  );

  const [enabled, setEnabled] = useState(true);
  const [eligibleCategorySlug, setEligibleCategorySlug] = useState("");
  const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

  // Hydrate form state once settings load
  useEffect(() => {
    if (!savedSettings || initialized) return;
    setEnabled(savedSettings.enabled);
    setEligibleCategorySlug(savedSettings.eligibleCategorySlug || "");
    setInitialized(true);
  }, [savedSettings, initialized]);

  // If saved slug doesn't match an existing regular category yet, keep a sensible default once categories load
  useEffect(() => {
    if (!initialized || eligibleCategories.length === 0) return;
    const exists = eligibleCategories.some(
      (cat) => normalizeCategoryToken(cat.slug) === normalizeCategoryToken(eligibleCategorySlug),
    );
    if (!exists && !eligibleCategorySlug) {
      setEligibleCategorySlug(eligibleCategories[0].slug);
    }
  }, [initialized, eligibleCategories, eligibleCategorySlug]);

  const selectedCategory = useMemo(
    () =>
      eligibleCategories.find(
        (cat) => normalizeCategoryToken(cat.slug) === normalizeCategoryToken(eligibleCategorySlug),
      ),
    [eligibleCategories, eligibleCategorySlug],
  );

  const selectedCategoryName =
    selectedCategory?.name || savedSettings?.eligibleCategoryName || eligibleCategorySlug || "";

  const isDirty = useMemo(() => {
    if (!savedSettings) return false;
    return (
      enabled !== savedSettings.enabled ||
      normalizeCategoryToken(eligibleCategorySlug) !==
        normalizeCategoryToken(savedSettings.eligibleCategorySlug)
    );
  }, [enabled, eligibleCategorySlug, savedSettings]);

  const handleEnabledChange = (value: boolean) => {
    setEnabled(value);
    if (saveStatus !== "idle") setSaveStatus("idle");
  };

  const handleCategoryChange = (slug: string) => {
    setEligibleCategorySlug(slug);
    if (saveStatus !== "idle") setSaveStatus("idle");
  };

  const handleSave = async () => {
    setSaveStatus("idle");
    setErrorMessage(null);

    if (enabled && !eligibleCategorySlug) {
      setSaveStatus("error");
      setErrorMessage("Please select an eligible category before saving.");
      return;
    }

    try {
      await saveMutation.mutateAsync({
        enabled,
        eligibleCategoryId: selectedCategory?.id ?? null,
        eligibleCategorySlug: selectedCategory?.slug ?? eligibleCategorySlug,
        eligibleCategoryName: selectedCategory?.name ?? selectedCategoryName,
        rewardCategoryId: usingMockCategoryFallback ? null : freebiesCategory.id,
        rewardCategoryName: freebiesCategory.name,
      });
      setSaveStatus("success");
      toast.success("Freebies offer settings saved");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save settings.";
      setSaveStatus("error");
      setErrorMessage(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* 1. Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-cocoa">Freebies</h1>
          <p className="mt-1 text-muted-foreground">
            Manage free product offers for your customers.
          </p>
        </div>

        <div className="inline-flex w-max items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-800">
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>
            {IS_FREEBIES_MOCK_ENABLED
              ? "Development Mock Adapter Active"
              : "Backend API Pending Integration"}
          </span>
        </div>
      </div>

      {usingMockCategoryFallback && !isLoadingCategories && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs font-medium text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            No category with slug <code>{DEFAULT_FREEBIES_CATEGORY_SLUG}</code> was returned from
            the API. Using a frontend mock category representation until the backend creates the
            default Freebies category.
          </p>
        </div>
      )}

      {/* 2. Offer Settings + 3. Offer Preview */}
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <FreebiesSettings
          enabled={enabled}
          onEnabledChange={handleEnabledChange}
          eligibleCategorySlug={eligibleCategorySlug}
          onEligibleCategoryChange={handleCategoryChange}
          categories={eligibleCategories}
          isLoadingCategories={isLoadingCategories}
          isDirty={isDirty}
          isSaving={saveMutation.isPending}
          saveStatus={saveStatus}
          errorMessage={errorMessage}
          onSave={handleSave}
          mockDisabledInProd={!IS_FREEBIES_MOCK_ENABLED}
        />

        <FreebiesOfferPreview enabled={enabled} eligibleCategoryName={selectedCategoryName} />
      </div>

      {/* 4. Available Freebies */}
      <FreebiesProductList
        products={freebiesProducts}
        isLoading={isLoadingProducts}
        isError={isProductsError}
        freebiesCategorySlug={freebiesCategory.slug}
      />
    </div>
  );
}
