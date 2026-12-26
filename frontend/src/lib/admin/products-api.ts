import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";

export type ProductStatus = "draft" | "published" | "archived";

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  fabric: string;
  wash_care: string;
  category_id: string | null;
  category: string; // The joined category name for display
  category_slug?: string;
  gender: string | null;
  tag: string | null;
  base_price: number;
  sale_price: number | null;
  sale_start: string | null;
  sale_end: string | null;
  status: ProductStatus;
  created_at: string;
  updated_at: string;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  size: string;
  sku: string;
  stock: number;
  reserved_stock: number;
  sales: number;
  price_override: number | null;
}

export interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  sort_order: number;
  file?: File;
}

export interface ProductWithDetails extends Product {
  variants: ProductVariant[];
  images: ProductImage[];
  total_stock: number;
}



// ==========================================
// API HOOKS
// ==========================================

export function useProducts() {
  return useQuery({
    queryKey: ["admin-products"],
    queryFn: async (): Promise<ProductWithDetails[]> => {
      const res = await apiFetch("/admin/products");
      if (!res.ok) throw new Error("Failed to fetch products");
      const data = await res.json();
      return data.map((p: any) => ({
        ...p,
        category: p.category?.name || "Uncategorized",
        category_slug: p.category?.slug || "",
        total_stock: p.variants?.reduce((sum: number, v: any) => sum + Math.max(0, (v.stock || 0) - (v.reserved_stock || 0)), 0) || 0
      }));
    },
    staleTime: 5 * 60 * 1000, // 5 minutes — prevents re-fetching on every page nav/tab focus
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: ["admin-product", id],
    queryFn: async (): Promise<ProductWithDetails | null> => {
      // Fetch only the single product — not the whole catalog
      const res = await apiFetch(`/admin/products/${id}`);
      if (!res.ok) throw new Error("Failed to fetch product");
      const p: any = await res.json();
      p.category_name = p.category?.name || "Uncategorized";
      p.category_slug = p.category?.slug || "";
      p.category = p.category?.name || "Uncategorized";
      p.total_stock = p.variants?.reduce((sum: number, v: any) => sum + Math.max(0, (v.stock || 0) - (v.reserved_stock || 0)), 0) || 0;
      return p;
    },
    enabled: !!id && id !== "new",
    staleTime: 2 * 60 * 1000, // 2 minutes for admin product detail
  });
}

export function useBulkUpdateProducts() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      ids?: string[];
      updates?: Partial<Product> & { clear_discount?: boolean };
      items?: { id: string; updates: Partial<Product> & { clear_discount?: boolean } }[];
    }) => {
      // Create a unified list of items to update
      const itemsToUpdate = payload.items || (payload.ids || []).map(id => ({ id, updates: payload.updates! }));

      for (const item of itemsToUpdate) {
        const bodyPayload: any = { ...item.updates };
        
        if (item.updates.clear_discount) {
          bodyPayload.sale_price = null;
          bodyPayload.sale_start = null;
          bodyPayload.sale_end = null;
        }
        delete bodyPayload.clear_discount;
        delete bodyPayload.discount_percentage;

        await apiFetch(`/admin/products/${item.id}`, {
          method: "PUT",
          body: JSON.stringify(bodyPayload)
        });
      }
      return { success: true };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success("Products updated successfully");
    },
    onError: () => {
      toast.error("Failed to update products");
    },
  });
}

export function useUpdateProductStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ProductStatus }) => {
      const res = await apiFetch(`/admin/products/${id}`, {
        method: "PUT",
        body: JSON.stringify({ status })
      });
      if (!res.ok) throw new Error("Failed to update status");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success("Status updated");
    },
    onError: () => {
      toast.error("Failed to update status");
    }
  });
}

export function useDeleteProducts() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) {
        await apiFetch(`/admin/products/${id}`, {
          method: "DELETE"
        });
      }
      return { success: true };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success("Products deleted permanently");
    },
  });
}

export function useSaveProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: Omit<ProductWithDetails, "total_stock">) => {
      const isNew = data.id.startsWith("p_new_") || data.id.startsWith("new_") || data.id === "new" || !data.id;
      
      const productPayload = {
        name: data.name,
        slug: data.slug,
        description: data.description,
        fabric: data.fabric,
        wash_care: data.wash_care,
        category_id: data.category_id,
        gender: data.gender || "unisex",
        tag: data.tag,
        base_price: data.base_price,
        sale_price: data.sale_price,
        sale_start: data.sale_start,
        sale_end: data.sale_end,
        status: data.status,
      };

      let productId = data.id;
      let newlyCreated = false;

      if (isNew) {
        const res = await apiFetch(`/admin/products`, {
          method: "POST",
          body: JSON.stringify(productPayload)
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.detail || "Failed to create product");
        }
        const created = await res.json();
        productId = created.id;
        newlyCreated = true;
      } else {
        const res = await apiFetch(`/admin/products/${productId}`, {
          method: "PUT",
          body: JSON.stringify(productPayload)
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.detail || "Failed to update product");
        }
      }

      try {
        // Handle variants (creation & updates)
        const incomingVariantIds = new Set(data.variants.map((v) => v.id));

      if (!isNew) {
        // Use the React Query cache to find existing product data — avoids a full catalog re-fetch
        const queryClient = (await import("@tanstack/react-query")).QueryClient;
        // Read the existing product variants/images directly from the already-fetched admin-products cache
        // by fetching just this single product from the backend
        const existingRes = await apiFetch(`/admin/products/${productId}`);
        const existingProduct = existingRes.ok ? await existingRes.json() : null;
        
        if (existingProduct) {
          // Delete removed variants
          if (existingProduct.variants) {
            for (const ev of existingProduct.variants) {
              if (!incomingVariantIds.has(ev.id)) {
                await apiFetch(`/admin/products/variants/${ev.id}`, { method: 'DELETE' });
              }
            }
          }
          
          // Delete removed images (e.g., when an image is rotated, its old ID is removed)
          const incomingImageIds = new Set(data.images.map((i) => i.id));
          if (existingProduct.images) {
            for (const ei of existingProduct.images) {
              if (!incomingImageIds.has(ei.id)) {
                await apiFetch(`/admin/products/images/${ei.id}`, { method: 'DELETE' });
              }
            }
          }
        }
      }

      for (const v of data.variants) {
        const variantPayload = {
          size: v.size,
          sku: v.sku || null,
          stock: v.stock,
          price_override: v.price_override
        };

        if (v.id.includes("new_") || !v.id) {
          const res = await apiFetch(`/admin/products/${productId}/variants`, {
            method: "POST",
            body: JSON.stringify(variantPayload)
          });
          if (!res.ok) {
             const err = await res.json();
             throw new Error(err.detail || "Failed to create variant");
          }
        } else {
          // Update existing variant
          const res = await apiFetch(`/admin/products/variants/${v.id}`, {
            method: "PUT",
            body: JSON.stringify(variantPayload)
          });
          if (!res.ok) {
             const err = await res.json();
             throw new Error(err.detail || "Failed to update variant");
          }
        }
      }

      // For images
      if (data.images) {
        for (const [index, img] of data.images.entries()) {
          if (img.file) {
            // 1. Request presigned URL
            const contentType = img.file.type || 'application/octet-stream';
            const reqRes = await apiFetch('/admin/products/upload/request-url', {
              method: 'POST',
              body: JSON.stringify({ filename: img.file.name, content_type: contentType })
            });
            if (!reqRes.ok) {
              const err = await reqRes.json().catch(() => ({}));
              throw new Error(err.detail || "Failed to get upload URL");
            }
            const { upload_url, file_path } = await reqRes.json();
            
            // 2. PUT to Supabase via backend (with apiFetch)
            const uploadRes = await apiFetch(upload_url, {
              method: 'PUT',
              body: img.file,
              headers: { 'Content-Type': contentType }
            });
            if (!uploadRes.ok) {
              const err = await uploadRes.json().catch(() => ({}));
              throw new Error(err.detail || "Failed to upload image");
            }
            
            // 3. Confirm upload
            const confirmRes = await apiFetch('/admin/products/upload/confirm', {
              method: 'POST',
              body: JSON.stringify({ file_path, product_id: productId, sort_order: index })
            });
            if (!confirmRes.ok) {
              const err = await confirmRes.json().catch(() => ({}));
              throw new Error(err.detail || "Failed to confirm upload to database");
            }
          }
        }
      }
      } catch (err) {
        // Rollback product creation if variants/images fail
        if (newlyCreated && productId) {
          try {
            await apiFetch(`/admin/products/${productId}`, { method: 'DELETE' });
          } catch (rollbackErr) {
            console.error("Failed to rollback product creation", rollbackErr);
          }
        }
        throw err;
      }

      return productId;
    },
    onSuccess: async (id, variables) => {
      await queryClient.refetchQueries({ queryKey: ["admin-products"] });
      queryClient.invalidateQueries({ queryKey: ["admin-product", id] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      if (variables.slug) {
        queryClient.invalidateQueries({ queryKey: ["products", variables.slug] });
      }
      toast.success("Product saved successfully");
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to save product");
    }
  });
}
