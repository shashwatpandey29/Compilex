"use client";

import type { PropsWithChildren, ReactNode } from "react";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";

import { cn } from "@/lib/utils";

type BentoCardProps = PropsWithChildren<{
  title: string;
  description: string;
  icon?: ReactNode;
  className?: string;
}>;

export function BentoCard({
  title,
  description,
  icon,
  className,
  children,
}: BentoCardProps) {
  const [mouse, setMouse] = useState({ x: 0, y: 0, active: false });

  const glowStyle = useMemo(() => {
    if (!mouse.active) {
      return {
        background:
          "linear-gradient(135deg, rgba(148,163,184,0.25), rgba(30,41,59,0.08) 45%, rgba(2,6,23,0) 100%)",
      };
    }

    return {
      background: `radial-gradient(280px circle at ${mouse.x}px ${mouse.y}px, rgba(56,189,248,0.55), rgba(34,211,238,0.2) 38%, rgba(2,6,23,0) 70%)`,
    };
  }, [mouse]);

  return (
    <motion.article
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        setMouse({
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
          active: true,
        });
      }}
      onMouseLeave={() => setMouse((previous) => ({ ...previous, active: false }))}
      whileHover={{ y: -3 }}
      transition={{ type: "spring", stiffness: 100, damping: 20 }}
      className={cn(
        "group relative overflow-hidden rounded-3xl p-[1px]",
        "shadow-[0_0_0_1px_rgba(255,255,255,0.04),0_18px_42px_rgba(0,0,0,0.55)]",
        className
      )}
    >
      <div className="pointer-events-none absolute inset-0 opacity-90" style={glowStyle} />

      <div className="relative flex h-full flex-col rounded-[calc(1.5rem-1px)] border border-white/10 bg-black/55 p-6 backdrop-blur-md">
        <div className="mb-4 flex items-center gap-3 text-sky-200/95">
          <div className="rounded-full border border-white/15 bg-white/5 p-2">{icon}</div>
          <h3 className="text-lg font-semibold tracking-[-0.02em] text-white">{title}</h3>
        </div>

        <p className="max-w-prose text-sm leading-relaxed text-zinc-300">{description}</p>

        <div className="mt-5 flex-1">{children}</div>
      </div>
    </motion.article>
  );
}
