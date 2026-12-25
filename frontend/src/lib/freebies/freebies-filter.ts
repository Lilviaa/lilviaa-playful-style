import { DEFAULT_FREEBIES_CATEGORY_SLUG } from "./freebies-types.ts";

export interface CategoryLike {
  id?: string | null;
  slug?: string | null;
  name?: string | null;
}

export interface ProductCategoryLike {
  category?: string | null;
  category_slug?: string | null;
  category_id?: string | null;
}

export function normalizeCategoryToken(value?: string | null): string {
  if (!value) return "";
  return value.trim().toLowerCase().replace(/[\s_]+/g, "-");
}

/**
 * Checks whether a category record represents the dedicated Freebies reward category.
 * Prefers stable ID and slug comparisons, falling back to normalized name only when
 * slug is missing.
 */
export function isFreebiesCategory(
  category: CategoryLike | null | undefined,
  freebiesCategoryId?: string | null,
): boolean {
  if (!category) return false;

  if (freebiesCategoryId && category.id && category.id === freebiesCategoryId) {
    return true;
  }

  const slugToken = normalizeCategoryToken(category.slug);
  if (slugToken) {
    return slugToken === DEFAULT_FREEBIES_CATEGORY_SLUG;
  }

  const nameToken = normalizeCategoryToken(category.name);
  return nameToken === DEFAULT_FREEBIES_CATEGORY_SLUG;
}

/**
 * Finds the dedicated Freebies category record from a list of categories, if present.
 */
export function findFreebiesCategory<T extends CategoryLike>(
  categories: T[] | null | undefined,
): T | undefined {
  if (!categories || categories.length === 0) return undefined;
  return categories.find((cat) => isFreebiesCategory(cat));
}

/**
 * Checks whether a product belongs to the Freebies category.
 * Supports both storefront products (where `category` holds the category slug)
 * and admin products (where `category_id` and `category_slug` are available).
 */
export function isFreebiesProduct(
  product: ProductCategoryLike | null | undefined,
  freebiesCategoryId?: string | null,
): boolean {
  if (!product) return false;

  if (freebiesCategoryId && product.category_id && product.category_id === freebiesCategoryId) {
    return true;
  }

  const slugToken = normalizeCategoryToken(product.category_slug);
  if (slugToken) {
    return slugToken === DEFAULT_FREEBIES_CATEGORY_SLUG;
  }

  const categoryToken = normalizeCategoryToken(product.category);
  return categoryToken === DEFAULT_FREEBIES_CATEGORY_SLUG;
}

/**
 * Excludes the Freebies category from storefront selectors and eligible-category dropdowns.
 */
export function filterOutFreebiesCategories<T extends CategoryLike>(
  categories: T[] | null | undefined,
  freebiesCategoryId?: string | null,
): T[] {
  if (!categories) return [];
  return categories.filter((cat) => !isFreebiesCategory(cat, freebiesCategoryId));
}

/**
 * Excludes all Freebies products from customer-facing discovery surfaces.
 */
export function filterOutFreebiesProducts<T extends ProductCategoryLike>(
  products: T[] | null | undefined,
  freebiesCategoryId?: string | null,
): T[] {
  if (!products) return [];
  return products.filter((product) => !isFreebiesProduct(product, freebiesCategoryId));
}

/**
 * Returns only products belonging to the Freebies category.
 */
export function filterOnlyFreebiesProducts<T extends ProductCategoryLike>(
  products: T[] | null | undefined,
  freebiesCategoryId?: string | null,
): T[] {
  if (!products) return [];
  return products.filter((product) => isFreebiesProduct(product, freebiesCategoryId));
}
