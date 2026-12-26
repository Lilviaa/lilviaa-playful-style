import { useQuery } from "@tanstack/react-query";
import type { Product } from "./products";
import { apiFetch } from "@/lib/api";
import { filterOutFreebiesProducts, normalizeCategoryToken } from "@/lib/freebies/freebies-filter";
import { DEFAULT_FREEBIES_CATEGORY_SLUG } from "@/lib/freebies/freebies-types";
export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";

export async function fetchProducts(category?: string, sort?: string, q?: string): Promise<Product[]> {
  // Never expose Freebies products through regular storefront discovery queries
  if (category && normalizeCategoryToken(category) === DEFAULT_FREEBIES_CATEGORY_SLUG) {
    return [];
  }
  const url = new URL(`${API_URL}/products`, window.location.origin);
  if (category && category !== "all") url.searchParams.append("category", category);
  if (sort && sort !== "featured") {
    const backendSort = sort.replace("-", "_");
    url.searchParams.append("sort", backendSort);
  }
  if (q) url.searchParams.append("q", q);
  const res = await apiFetch(`/products${url.search}`);
  if (!res.ok) throw new Error("Failed to fetch products");
  const data = (await res.json()) as Product[];
  return filterOutFreebiesProducts(data);
}

export async function fetchFeaturedProducts(): Promise<Product[]> {
  const res = await apiFetch(`/products/featured`);
  if (!res.ok) throw new Error("Failed to fetch featured products");
  const data = (await res.json()) as Product[];
  return filterOutFreebiesProducts(data);
}

export async function fetchProduct(slug: string): Promise<Product> {
  const res = await apiFetch(`/products/${encodeURIComponent(slug)}`);
  if (!res.ok) {
    if (res.status === 404) throw new Error("Product not found");
    throw new Error("Failed to fetch product");
  }
  return res.json();
}

// React Query Hooks
export function useProducts(category?: string, sort?: string, q?: string, enabled: boolean = true) {
  return useQuery({
    queryKey: ["products", category, sort, q],
    queryFn: () => fetchProducts(category, sort, q),
    enabled,
    staleTime: 5 * 60 * 1000, // 5 minutes — prevents re-fetching on every page nav/tab focus
  });
}

export function useFeaturedProducts() {
  return useQuery({
    queryKey: ["products", "featured"],
    queryFn: fetchFeaturedProducts,
    staleTime: 5 * 60 * 1000,
  });
}

export function useProduct(slug: string) {
  return useQuery({
    queryKey: ["products", slug],
    queryFn: () => fetchProduct(slug),
    enabled: !!slug,
    staleTime: 5 * 60 * 1000,
  });
}

export type Category = {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sort_order: number;
  emoji?: string;
  applicable_genders: string[];
};

export async function fetchCategories(): Promise<Category[]> {
  const res = await fetch(`${API_URL}/categories`);
  if (!res.ok) throw new Error("Failed to fetch categories");
  return res.json();
}

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: fetchCategories,
  });
}
