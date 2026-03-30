"use client";

import type { PropsWithChildren } from "react";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";

import { cn } from "@/lib/utils";

type ScrollScaleSectionProps = PropsWithChildren<{
  className?: string;
}>;

export function ScrollScaleSection({ className, children }: ScrollScaleSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  const scale = useTransform(scrollYProgress, [0, 0.4, 1], [1, 0.985, 0.92]);
  const opacity = useTransform(scrollYProgress, [0, 0.8, 1], [1, 0.9, 0.75]);
  const y = useTransform(scrollYProgress, [0, 1], [0, 28]);

  return (
    <motion.section
      ref={sectionRef}
      style={{ scale, opacity, y }}
      className={cn("will-change-transform", className)}
    >
      {children}
    </motion.section>
  );
}
