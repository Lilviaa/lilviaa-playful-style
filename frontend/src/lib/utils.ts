import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatOrderId(rawOrderId: string | number, displayId?: string): string {
  if (displayId) {
    if (displayId.startsWith('ORD-LV-')) {
      return displayId.replace('ORD-LV-', 'ORD-LIL-');
    }
    return displayId;
  }
  if (!rawOrderId) return '';
  const strId = String(rawOrderId);
  
  // If it's already an ORD-LIL- display ID, return it
  if (strId.startsWith('ORD-LIL-')) {
    return strId;
  }
  // Convert legacy ORD-LV- prefix
  if (strId.startsWith('ORD-LV-')) {
    return strId.replace('ORD-LV-', 'ORD-LIL-');
  }

  // If pure numeric (e.g. order_number)
  if (/^\d+$/.test(strId)) {
    return `ORD-LIL-${strId.padStart(4, '0')}`;
  }
  
  try {
    const cleanId = strId.replace(/-/g, '').substring(0, 6);
    const parsedInt = parseInt(cleanId, 16);
    if (!isNaN(parsedInt)) {
      const numericHash = parsedInt.toString().padStart(6, '0');
      return `ORD-LIL-${numericHash}`;
    }
  } catch (e) {
    // Fallback
  }
  
  return `ORD-LIL-${strId.substring(0, 6).toUpperCase()}`;
}

export const FALLBACK_IMAGE_URL =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500'%3E%3Crect width='400' height='500' fill='%23f5ede0'/%3E%3Cg fill='none' stroke='%23c4b299' stroke-width='8' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='135' y='185' width='130' height='110' rx='14'/%3E%3Ccircle cx='175' cy='223' r='11'/%3E%3Cpath d='M145 278l38-36 28 26 22-20 22 30'/%3E%3C/g%3E%3C/svg%3E";

export function handleImageFallback(e: { currentTarget: HTMLImageElement }, rawUrl?: string | null): void {
  const img = e.currentTarget;
  if (rawUrl && img.dataset.triedRaw !== "1" && img.src !== rawUrl) {
    img.dataset.triedRaw = "1";
    img.src = rawUrl;
    return;
  }
  if (img.src !== FALLBACK_IMAGE_URL) {
    img.src = FALLBACK_IMAGE_URL;
  }
}

export function getOptimizedImageUrl(url: string, _width: number = 400, _quality: number = 75): string {
  if (!url) return "";
  // Uploaded images are already resized (max 1200px) and encoded as WebP by the backend.
  // Supabase's /storage/v1/render/image/public/ transform endpoint returns 403 Forbidden
  // on this project, so serve the direct public object URL instead.
  return url;
}
