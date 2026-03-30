"use client";

import type { PropsWithChildren } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

import { Button, type ButtonProps } from "@/components/ui/button";

type MagneticButtonProps = PropsWithChildren<ButtonProps>;

export function MagneticButton({ children, onMouseMove, onMouseLeave, ...props }: MagneticButtonProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const springX = useSpring(x, { stiffness: 180, damping: 16, mass: 0.35 });
  const springY = useSpring(y, { stiffness: 180, damping: 16, mass: 0.35 });

  return (
    <motion.div
      style={{ x: springX, y: springY }}
      transition={{ type: "spring", stiffness: 100, damping: 20 }}
      className="inline-flex"
    >
      <Button
        {...props}
        onMouseMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const offsetX = event.clientX - (bounds.left + bounds.width / 2);
          const offsetY = event.clientY - (bounds.top + bounds.height / 2);

          x.set(offsetX * 0.2);
          y.set(offsetY * 0.2);

          onMouseMove?.(event);
        }}
        onMouseLeave={(event) => {
          x.set(0);
          y.set(0);
          onMouseLeave?.(event);
        }}
      >
        {children}
      </Button>
    </motion.div>
  );
}
