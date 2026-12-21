"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";

/**
 * The pre-redesign home card's 3D tilt: turned slightly away on wide
 * screens (lg and up), straightening a little on hover. Flat with reduced motion.
 */
export function TiltCard({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  // Tilt only on wide screens (Tailwind lg); on a phone it just squeezes the card.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 64rem)");
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  if (reduceMotion || !wide) return <>{children}</>;

  return (
    <div className="perspective-[1000px]">
      <motion.div
        initial={{ rotateY: 0, rotateX: 0, scale: 1 }}
        animate={{ rotateY: -10, rotateX: 3, scale: 1 }}
        whileHover={{ scale: 1.02, rotateY: -4, rotateX: 2 }}
        transition={{ duration: 0.5, ease: "easeOut", delay: 0.1 }}
        style={{ transformStyle: "preserve-3d" }}
        className="shadow-xl"
      >
        {children}
      </motion.div>
    </div>
  );
}
