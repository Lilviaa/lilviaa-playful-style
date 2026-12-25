import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";

interface GiftConfettiPiece {
  id: number;
  x: number;
  y: number;
  rotate: number;
  scale: number;
  color: string;
  shape: "star" | "ribbon" | "dot";
  delay: number;
}

const CONFETTI_PIECES: GiftConfettiPiece[] = [
  { id: 1, x: -34, y: -44, rotate: -35, scale: 1.05, color: "#e56f82", shape: "star", delay: 0 },
  { id: 2, x: -16, y: -56, rotate: 20, scale: 0.9, color: "#f4c84b", shape: "dot", delay: 0.03 },
  { id: 3, x: 4, y: -62, rotate: -18, scale: 1.0, color: "#6ec7b0", shape: "ribbon", delay: 0.02 },
  { id: 4, x: 24, y: -54, rotate: 32, scale: 1.05, color: "#b695df", shape: "star", delay: 0.05 },
  { id: 5, x: 38, y: -38, rotate: 48, scale: 0.9, color: "#f4a5b1", shape: "ribbon", delay: 0.06 },
  { id: 6, x: -42, y: -24, rotate: -50, scale: 0.85, color: "#6ec7b0", shape: "dot", delay: 0.07 },
  { id: 7, x: 44, y: -20, rotate: 40, scale: 0.85, color: "#f4c84b", shape: "ribbon", delay: 0.08 },
  { id: 8, x: -8, y: -40, rotate: 12, scale: 0.85, color: "#b695df", shape: "dot", delay: 0.04 },
  { id: 9, x: 18, y: -42, rotate: -26, scale: 0.9, color: "#e56f82", shape: "dot", delay: 0.05 },
  { id: 10, x: -24, y: -30, rotate: -20, scale: 0.78, color: "#f4c84b", shape: "star", delay: 0.09 },
];

interface AnimatedGiftBoxProps {
  /** Whether the lid should play the shake → pop open → confetti choreography */
  isUnlocked: boolean;
  /** Increment to replay the unlock opening sequence cleanly */
  animationKey?: number;
  /** Shows a subtle mint checkmark badge once all free gifts are claimed */
  allClaimed?: boolean;
  size?: "sm" | "md" | "lg";
}

/**
 * Custom animated SVG gift box with shaking base, hinged popping lid,
 * golden bow, and pastel confetti/stars erupting right from inside the box.
 */
export function AnimatedGiftBox({
  isUnlocked,
  animationKey = 0,
  allClaimed = false,
  size = "md",
}: AnimatedGiftBoxProps) {
  const prefersReducedMotion = useReducedMotion();
  const dim = size === "sm" ? "h-11 w-11" : size === "lg" ? "h-16 w-16" : "h-14 w-14";
  const shouldAnimateOpen = isUnlocked && !prefersReducedMotion;

  return (
    <div className={`relative flex shrink-0 items-center justify-center ${dim}`}>
      {/* Confetti erupting directly out of the gift box top */}
      {shouldAnimateOpen && animationKey > 0 && (
        <div
          key={`confetti-${animationKey}`}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-2 z-20 h-0 w-0"
        >
          {CONFETTI_PIECES.map((p) => (
            <motion.span
              key={p.id}
              initial={{ opacity: 0, x: 0, y: 6, scale: 0.2, rotate: 0 }}
              animate={{
                opacity: [0, 1, 1, 0],
                x: p.x,
                y: p.y,
                scale: [0.25, p.scale * 1.15, p.scale, 0.35],
                rotate: p.rotate,
              }}
              transition={{
                duration: 0.9,
                delay: 0.45 + p.delay,
                ease: [0.16, 1, 0.3, 1],
                times: [0, 0.2, 0.68, 1],
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2"
            >
              {p.shape === "star" ? (
                <svg width="11" height="11" viewBox="0 0 24 24" fill={p.color}>
                  <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z" />
                </svg>
              ) : p.shape === "ribbon" ? (
                <span
                  className="block h-1.5 w-3 rounded-full"
                  style={{ backgroundColor: p.color }}
                />
              ) : (
                <span
                  className="block h-2 w-2 rounded-full"
                  style={{ backgroundColor: p.color }}
                />
              )}
            </motion.span>
          ))}
        </div>
      )}

      {/* Subtle pastel glow halo when unlocked */}
      {isUnlocked && (
        <motion.div
          key={`glow-${animationKey}`}
          aria-hidden="true"
          initial={prefersReducedMotion ? false : { opacity: 0.2, scale: 0.75 }}
          animate={{ opacity: [0.2, 0.75, 0.45], scale: [0.75, 1.18, 1.02] }}
          transition={{ duration: 0.9, delay: 0.35, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-tr from-butter/70 via-blush/50 to-mint/70 blur-md"
        />
      )}

      {/* Gift box SVG with shake + hinged lid pop */}
      <motion.svg
        key={`box-${animationKey}`}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 h-full w-full overflow-visible drop-shadow-sm"
        initial={false}
        animate={
          shouldAnimateOpen && animationKey > 0
            ? {
                rotate: [0, -7, 7, -5, 4, 0],
                scale: [1, 1.04, 1.04, 1, 1.02, 1],
              }
            : { rotate: 0, scale: 1 }
        }
        transition={{
          duration: 0.34,
          delay: 0.14,
          ease: "easeInOut",
        }}
        aria-hidden="true"
      >
        {/* Warm glow inside the open box */}
        {isUnlocked && (
          <motion.ellipse
            cx="32"
            cy="27"
            rx="16"
            ry="5"
            fill="#FDE68A"
            initial={prefersReducedMotion ? { opacity: 0.85 } : { opacity: 0 }}
            animate={{ opacity: [0, 0.95, 0.7] }}
            transition={{ duration: 0.45, delay: 0.45 }}
          />
        )}

        {/* Gift Box Body */}
        <rect x="13" y="28" width="38" height="27" rx="5" fill="#EA7B8E" />
        <rect x="13" y="28" width="38" height="5" rx="2" fill="#DC667B" opacity="0.45" />
        {/* Vertical ribbon on body */}
        <rect x="28.5" y="28" width="7" height="27" fill="#FFF7E9" />
        {/* Subtle shadow strip at bottom */}
        <rect x="13" y="49" width="38" height="6" rx="3" fill="#B64B5E" opacity="0.16" />

        {/* Hinged Gift Lid + Bow */}
        <motion.g
          style={{ transformOrigin: "11px 28px" }}
          initial={
            prefersReducedMotion
              ? { rotate: isUnlocked ? -24 : 0, y: isUnlocked ? -5 : 0 }
              : { rotate: 0, y: 0, x: 0 }
          }
          animate={
            isUnlocked
              ? prefersReducedMotion
                ? { rotate: -24, y: -5, x: -2 }
                : {
                    rotate: [0, -34, -22, -26],
                    y: [0, -10, -4, -6],
                    x: [0, -3, -1, -2],
                  }
              : { rotate: 0, y: 0, x: 0 }
          }
          transition={{
            duration: 0.55,
            delay: isUnlocked ? 0.42 : 0,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {/* Lid */}
          <rect x="9" y="20" width="46" height="9" rx="3.5" fill="#F295A5" />
          {/* Lid ribbon */}
          <rect x="28.5" y="20" width="7" height="9" fill="#FFF7E9" />
          {/* Golden Bow loops */}
          <path
            d="M32 20C28 11 19 10 19 15.5C19 19 25.5 20 32 20Z"
            fill="#F6D167"
            stroke="#D9A726"
            strokeWidth="1.2"
          />
          <path
            d="M32 20C36 11 45 10 45 15.5C45 19 38.5 20 32 20Z"
            fill="#F6D167"
            stroke="#D9A726"
            strokeWidth="1.2"
          />
          <circle cx="32" cy="19.5" r="3.4" fill="#FFF7E9" stroke="#D9A726" strokeWidth="1.2" />
        </motion.g>
      </motion.svg>

      {/* Checkmark badge when all unlocked gifts are selected */}
      {allClaimed && (
        <motion.span
          initial={prefersReducedMotion ? false : { scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 22 }}
          className="absolute -bottom-0.5 -right-0.5 z-30 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm ring-2 ring-cream"
        >
          <Check className="h-3 w-3 stroke-[3]" />
        </motion.span>
      )}
    </div>
  );
}
