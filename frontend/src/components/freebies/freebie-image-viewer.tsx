import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { cn, FALLBACK_IMAGE_URL, getOptimizedImageUrl, handleImageFallback } from "@/lib/utils";

interface FreebieImageViewerProps {
  open: boolean;
  onClose: () => void;
  images: string[];
  initialIndex?: number;
  productName: string;
  /** Optional per-image label (e.g. "Size Chart") indexed alongside `images`. */
  labels?: Array<string | undefined>;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.25;
const SWIPE_THRESHOLD = 48;

function getTouchDistance(t1: React.Touch, t2: React.Touch): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

/**
 * Fullscreen image viewer rendered in a portal so it overlays Vaul bottom sheets
 * and Radix dialogs cleanly on iOS Safari and Android Chrome.
 *
 * Supports: swipe left/right, pinch-to-zoom, pan when zoomed, double-tap zoom,
 * keyboard navigation, image counter, and size chart / uncropped object-contain view.
 */
export function FreebieImageViewer({
  open,
  onClose,
  images,
  initialIndex = 0,
  productName,
  labels,
}: FreebieImageViewerProps) {
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  const safeImages = images.filter(Boolean).length > 0 ? images.filter(Boolean) : [FALLBACK_IMAGE_URL];
  const hasMultiple = safeImages.length > 1;

  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Touch gesture refs
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef(1);
  const singleTouchStartRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Reset index and zoom whenever opened
  useEffect(() => {
    if (open) {
      const clamped = Math.max(0, Math.min(initialIndex, safeImages.length - 1));
      setActiveIndex(clamped);
      setScale(1);
      setOffset({ x: 0, y: 0 });
      setDragX(0);
      setIsDragging(false);
    }
  }, [open, initialIndex, safeImages.length]);

  const resetZoom = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragX(0);
  }, []);

  const goPrev = useCallback(() => {
    if (!hasMultiple) return;
    resetZoom();
    setActiveIndex((prev) => (prev === 0 ? safeImages.length - 1 : prev - 1));
  }, [hasMultiple, resetZoom, safeImages.length]);

  const goNext = useCallback(() => {
    if (!hasMultiple) return;
    resetZoom();
    setActiveIndex((prev) => (prev === safeImages.length - 1 ? 0 : prev + 1));
  }, [hasMultiple, resetZoom, safeImages.length]);

  const toggleZoom = useCallback(() => {
    if (scale > 1.05) {
      resetZoom();
    } else {
      setScale(DOUBLE_TAP_SCALE);
      setOffset({ x: 0, y: 0 });
      setDragX(0);
    }
  }, [scale, resetZoom]);

  // Keyboard navigation: Escape closes ONLY this viewer (never the underlying drawer)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        goNext();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [open, onClose, goPrev, goNext]);

  const clampOffset = useCallback((x: number, y: number, targetScale: number) => {
    if (targetScale <= 1) return { x: 0, y: 0 };
    const rect = containerRef.current?.getBoundingClientRect();
    const maxX = rect ? (rect.width * (targetScale - 1)) / 2 : 240;
    const maxY = rect ? (rect.height * (targetScale - 1)) / 2 : 240;
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  }, []);

  const handleTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (e.touches.length === 2) {
      pinchStartDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartScaleRef.current = scale;
      singleTouchStartRef.current = null;
      setIsDragging(true);
      setDragX(0);
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      const now = Date.now();
      const prevTap = lastTapRef.current;

      // Double-tap zoom detection
      if (
        prevTap &&
        now - prevTap.time < 280 &&
        Math.hypot(t.clientX - prevTap.x, t.clientY - prevTap.y) < 32
      ) {
        lastTapRef.current = null;
        if (scale > 1.05) {
          resetZoom();
        } else {
          setScale(DOUBLE_TAP_SCALE);
          setOffset({ x: 0, y: 0 });
        }
        return;
      }

      lastTapRef.current = { time: now, x: t.clientX, y: t.clientY };
      singleTouchStartRef.current = {
        x: t.clientX,
        y: t.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      };
      setIsDragging(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const nextScale = Math.max(
        MIN_SCALE,
        Math.min(MAX_SCALE, (dist / pinchStartDistRef.current) * pinchStartScaleRef.current),
      );
      setScale(nextScale);
      setOffset((prev) => clampOffset(prev.x, prev.y, nextScale));
      return;
    }

    if (e.touches.length === 1 && singleTouchStartRef.current) {
      const t = e.touches[0];
      const dx = t.clientX - singleTouchStartRef.current.x;
      const dy = t.clientY - singleTouchStartRef.current.y;

      if (scale > 1.05) {
        setOffset(
          clampOffset(
            singleTouchStartRef.current.offsetX + dx,
            singleTouchStartRef.current.offsetY + dy,
            scale,
          ),
        );
      } else if (hasMultiple && Math.abs(dx) > Math.abs(dy)) {
        setDragX(dx * 0.65);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (e.touches.length < 2) {
      pinchStartDistRef.current = null;
    }
    if (scale < 1.08) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    }

    if (e.touches.length === 0) {
      setIsDragging(false);
      if (scale <= 1.05 && hasMultiple && singleTouchStartRef.current) {
        if (dragX > SWIPE_THRESHOLD) {
          goPrev();
        } else if (dragX < -SWIPE_THRESHOLD) {
          goNext();
        }
      }
      setDragX(0);
      singleTouchStartRef.current = null;
    }
  };

  const currentSrc = safeImages[activeIndex] ?? FALLBACK_IMAGE_URL;
  const currentLabel = labels?.[activeIndex];

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="freebie-fullscreen-viewer"
          data-vaul-no-drag
          data-freebie-image-viewer="true"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label={`Fullscreen preview of ${productName}`}
          className="pointer-events-auto fixed inset-0 z-[200] flex flex-col bg-black/92 text-white backdrop-blur-sm select-none"
          style={{ touchAction: "none" }}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          {/* Top Bar */}
          <div
            className="relative z-10 flex shrink-0 items-center justify-between gap-3 px-4 pb-3"
            style={{ paddingTop: "calc(env(safe-area-inset-top) + 12px)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{productName}</p>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-white/75">
                {hasMultiple && (
                  <span className="font-bold tabular-nums">
                    {activeIndex + 1} / {safeImages.length}
                  </span>
                )}
                {currentLabel && (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    {currentLabel}
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={toggleZoom}
                aria-label={scale > 1.05 ? "Zoom out" : "Zoom in"}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 active:scale-95"
              >
                {scale > 1.05 ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close fullscreen preview"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 active:scale-95"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Image Stage */}
          <div
            ref={containerRef}
            className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {/* Desktop / Tap Arrows */}
            {hasMultiple && scale <= 1.05 && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/75 active:scale-95"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/75 active:scale-95"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              </>
            )}

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${currentSrc}-${activeIndex}`}
                initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="flex h-full w-full items-center justify-center"
              >
                <img
                  src={getOptimizedImageUrl(currentSrc, 1200, 90)}
                  alt={`${productName} — image ${activeIndex + 1} of ${safeImages.length}`}
                  draggable={false}
                  onDoubleClick={toggleZoom}
                  onError={(e) => handleImageFallback(e, currentSrc)}
                  style={{
                    transform: `translate3d(${scale > 1.05 ? offset.x : dragX}px, ${scale > 1.05 ? offset.y : 0}px, 0) scale(${scale})`,
                    transition: isDragging ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                  className={cn(
                    "max-h-[78dvh] max-w-full rounded-xl object-contain will-change-transform",
                    scale > 1.05 ? "cursor-zoom-out" : "cursor-zoom-in",
                  )}
                />
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Bottom Controls: Thumbnails + Dots + Hint */}
          <div
            className="relative z-10 flex shrink-0 flex-col items-center gap-2.5 px-4 pt-3"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 14px)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {hasMultiple && (
              <>
                <div className="flex max-w-full items-center gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {safeImages.map((src, idx) => (
                    <button
                      key={`${src}-${idx}`}
                      type="button"
                      onClick={() => {
                        resetZoom();
                        setActiveIndex(idx);
                      }}
                      aria-label={`View image ${idx + 1}`}
                      className={cn(
                        "h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 bg-white/10 transition-all",
                        idx === activeIndex
                          ? "border-white opacity-100"
                          : "border-transparent opacity-55 hover:opacity-85",
                      )}
                    >
                      <img
                        src={getOptimizedImageUrl(src, 140, 75)}
                        alt=""
                        draggable={false}
                        onError={(e) => handleImageFallback(e, src)}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {safeImages.map((_, idx) => (
                    <span
                      key={idx}
                      className={cn(
                        "h-1.5 rounded-full transition-all",
                        idx === activeIndex ? "w-5 bg-white" : "w-1.5 bg-white/40",
                      )}
                    />
                  ))}
                </div>
              </>
            )}

            <p className="text-[11px] font-medium text-white/55">
              {hasMultiple ? "Swipe to browse · " : ""}Pinch or double-tap to zoom
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
