import { motion, useReducedMotion } from "framer-motion";

interface Particle {
  id: number;
  x: number;
  y: number;
  rotate: number;
  scale: number;
  color: string;
  shape: "dot" | "star" | "pill";
  delay: number;
}

const PARTICLES: Particle[] = [
  { id: 1, x: -58, y: -42, rotate: -25, scale: 1, color: "var(--primary)", shape: "star", delay: 0.05 },
  { id: 2, x: -34, y: -56, rotate: 20, scale: 0.85, color: "var(--butter)", shape: "dot", delay: 0.08 },
  { id: 3, x: 36, y: -58, rotate: -15, scale: 0.9, color: "var(--mint)", shape: "pill", delay: 0.06 },
  { id: 4, x: 64, y: -38, rotate: 35, scale: 1, color: "var(--lilac)", shape: "star", delay: 0.1 },
  { id: 5, x: -68, y: -6, rotate: -40, scale: 0.8, color: "var(--mint)", shape: "pill", delay: 0.12 },
  { id: 6, x: 72, y: -8, rotate: 28, scale: 0.8, color: "var(--butter)", shape: "dot", delay: 0.14 },
  { id: 7, x: -46, y: 34, rotate: 18, scale: 0.75, color: "var(--lilac)", shape: "dot", delay: 0.16 },
  { id: 8, x: 48, y: 32, rotate: -30, scale: 0.85, color: "var(--blush)", shape: "pill", delay: 0.15 },
];

/**
 * Subtle, playful pastel celebration burst localized to the offer card.
 * Non-blocking (pointer-events-none) and respects prefers-reduced-motion.
 */
export function FreebieCelebration({ active }: { active: boolean }) {
  const prefersReducedMotion = useReducedMotion();

  if (!active || prefersReducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl"
    >
      <div className="relative flex h-full w-full items-center justify-center">
        {PARTICLES.map((p) => (
          <motion.span
            key={p.id}
            initial={{ opacity: 0, x: 0, y: 0, scale: 0.3, rotate: 0 }}
            animate={{
              opacity: [0, 1, 1, 0],
              x: p.x,
              y: p.y,
              scale: [0.3, p.scale * 1.1, p.scale, 0.4],
              rotate: p.rotate,
            }}
            transition={{
              duration: 1.0,
              delay: p.delay,
              ease: [0.22, 1, 0.36, 1],
              times: [0, 0.25, 0.7, 1],
            }}
            className="absolute"
          >
            {p.shape === "star" ? (
              <svg width="12" height="12" viewBox="0 0 24 24" fill={p.color}>
                <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z" />
              </svg>
            ) : p.shape === "pill" ? (
              <span
                className="block h-1.5 w-3.5 rounded-full"
                style={{ backgroundColor: p.color }}
              />
            ) : (
              <span
                className="block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: p.color }}
              />
            )}
          </motion.span>
        ))}
      </div>
    </div>
  );
}
