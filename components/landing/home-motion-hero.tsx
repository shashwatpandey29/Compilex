"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

type Particle = {
  angle: number;
  row: number;
  speed: number;
  size: number;
  alpha: number;
  ring: number;
};

function useParticleBackground(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  width: number,
  height: number,
  accentRgb: [number, number, number],
  mouseRef: React.RefObject<{ x: number; y: number }>
) {
  const particles = useRef<Particle[]>([]);
  const rafRef = useRef(0);

  useEffect(() => {
    particles.current = [];

    const rings = 3;
    const perRing = 90;

    for (let r = 0; r < rings; r += 1) {
      for (let i = 0; i < perRing; i += 1) {
        particles.current.push({
          angle: (i / perRing) * Math.PI * 2 + Math.random() * 0.04,
          row: Math.floor(Math.random() * 28),
          speed: (r === 1 ? -1 : 1) * (0.00055 + Math.random() * 0.00045),
          size: 0.7 + Math.random() * 1.4,
          alpha: 0.1 + Math.random() * 0.8,
          ring: r,
        });
      }
    }
  }, [width, height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !width || !height) {
      return;
    }

    const maybeContext = canvas.getContext("2d");
    if (!maybeContext) {
      return;
    }
    const context: CanvasRenderingContext2D = maybeContext;

    const [r, g, b] = accentRgb;
    const cx = width / 2;
    const cy = height / 2;
    const baseR = Math.min(width, height) * 0.34;
    const tubeR = Math.min(width, height) * 0.08;

    function frame() {
      context.clearRect(0, 0, width, height);

      const mx = (mouseRef.current.x - 0.5) * 30;
      const my = (mouseRef.current.y - 0.5) * 16;

      for (const particle of particles.current) {
        particle.angle += particle.speed;
        const rScale = 0.72 + particle.ring * 0.2;
        const ta = (particle.row / 28 - 0.5) * Math.PI * 0.55;
        const mr = baseR * rScale;

        const x = cx + (mr + tubeR * Math.cos(ta)) * Math.cos(particle.angle) + mx;
        const y =
          cy +
          (mr + tubeR * Math.cos(ta)) * Math.sin(particle.angle) * 0.3 +
          tubeR * Math.sin(ta) * 0.55 +
          my;

        const depth = 0.3 + 0.7 * (Math.sin(particle.angle + Math.PI) * 0.5 + 0.5);
        const alpha = particle.alpha * depth;

        context.beginPath();
        context.arc(x, y, particle.size, 0, Math.PI * 2);
        context.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(2)})`;
        context.fill();
      }

      rafRef.current = requestAnimationFrame(frame);
    }

    rafRef.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafRef.current);
  }, [canvasRef, width, height, accentRgb, mouseRef]);
}

export function HomeMotionHero() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: 0.5, y: 0.5 });
  const [size, setSize] = useState({ width: 1100, height: 700 });

  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }

      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, []);

  useParticleBackground(canvasRef, size.width, size.height, [99, 102, 241], mouseRef);

  return (
    <div
      ref={containerRef}
      className="relative min-h-[100vh] overflow-hidden bg-[#060709]"
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        mouseRef.current = {
          x: (event.clientX - rect.left) / rect.width,
          y: (event.clientY - rect.top) / rect.height,
        };
      }}
      onMouseLeave={() => {
        mouseRef.current = { x: 0.5, y: 0.5 };
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_50%_38%,#101a3b,#090c17_55%,#060709)]" />
      <canvas ref={canvasRef} width={size.width} height={size.height} className="pointer-events-none absolute inset-0 h-full w-full" />

      <div
        className="pointer-events-none absolute inset-0 opacity-[0.045]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      <div className="relative z-10 flex min-h-[75vh] flex-col items-center justify-center px-4 text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.6, ease: "easeOut" }}
          className="mb-8 cursor-pointer rounded-full border border-gray-300/50 bg-white/30 px-5 py-2 shadow-sm backdrop-blur-md transition-colors hover:bg-white/50 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
        >
          <span className="flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500" />
            </span>
            Introducing Hackathon UI 2.0
          </span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.8, ease: "easeOut" }}
          className="pointer-events-auto text-6xl font-extrabold leading-[1.1] tracking-tighter md:text-7xl lg:text-8xl"
        >
          <span className="bg-gradient-to-b from-gray-900 to-gray-600 bg-clip-text text-transparent dark:from-white dark:to-white/50">
            Build Beyond
          </span>
          <br />
          <span className="bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-purple-400">
            Limits.
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.8, ease: "easeOut" }}
          className="pointer-events-auto mx-auto mt-8 max-w-2xl text-lg leading-relaxed text-gray-600 dark:text-gray-400 md:text-xl"
        >
          A new-generation frontend architecture designed for intelligent systems and modern enterprise innovation.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7, duration: 0.8, ease: "easeOut" }}
          className="pointer-events-auto mt-12 flex w-full flex-col gap-4 sm:w-auto sm:flex-row"
        >
          <Link href="/ide" className="rounded-full bg-gray-900 px-8 py-3.5 text-base font-semibold text-white shadow-[0_0_40px_-10px_rgba(59,130,246,0.5)] transition-all duration-300 hover:scale-105 hover:shadow-[0_0_60px_-15px_rgba(59,130,246,0.7)] dark:bg-white dark:text-gray-900">
            Initialize System
          </Link>

          <Link href="/" className="rounded-full border border-gray-200 bg-white/20 px-8 py-3.5 text-base font-semibold text-gray-900 backdrop-blur-md transition-all duration-300 hover:bg-white/40 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10">
            View Landing
          </Link>
        </motion.div>
      </div>
    </div>
  );
}
