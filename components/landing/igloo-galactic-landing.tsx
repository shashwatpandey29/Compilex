"use client";

import type { CSSProperties } from "react";
import { motion, useMotionTemplate, useMotionValue, useSpring } from "framer-motion";

import { BentoCard } from "@/components/landing/bento-card";
import { GalacticSignal } from "@/components/landing/galactic-signal";
import { MagneticButton } from "@/components/landing/magnetic-button";
import { Reveal } from "@/components/landing/reveal";
import { ScrollScaleSection } from "@/components/landing/scroll-scale-section";
import { Button } from "@/components/ui/button";

const noiseStyle: CSSProperties = {
  backgroundImage:
    "radial-gradient(rgba(255,255,255,0.09) 0.5px, transparent 0.6px), radial-gradient(rgba(255,255,255,0.04) 0.5px, transparent 0.6px)",
  backgroundPosition: "0 0, 13px 13px",
  backgroundSize: "26px 26px",
};

function OrbitIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" />
      <ellipse cx="12" cy="12" rx="9" ry="4.5" stroke="currentColor" strokeWidth="1.2" />
      <ellipse cx="12" cy="12" rx="4.5" ry="9" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
      <path d="M12 3L14.9 9.1L21 12L14.9 14.9L12 21L9.1 14.9L3 12L9.1 9.1L12 3Z" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function PulseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
      <path d="M3 12H7L10 6L14 18L17 12H21" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 backdrop-blur-md">
      <p className="text-xs uppercase tracking-[0.14em] text-zinc-500">{label}</p>
      <p className="mt-1 text-lg font-semibold tracking-[-0.02em] text-zinc-100">{value}</p>
    </div>
  );
}

export function IglooGalacticLanding() {
  const cursorX = useMotionValue(50);
  const cursorY = useMotionValue(50);

  const smoothX = useSpring(cursorX, { stiffness: 120, damping: 20, mass: 0.6 });
  const smoothY = useSpring(cursorY, { stiffness: 120, damping: 20, mass: 0.6 });

  const cursorGlow = useMotionTemplate`radial-gradient(560px circle at ${smoothX}% ${smoothY}%, rgba(56,189,248,0.26), rgba(0,0,0,0) 58%)`;

  return (
    <main
      className="relative min-h-screen overflow-x-clip bg-black text-zinc-100"
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;

        cursorX.set(x);
        cursorY.set(y);
      }}
      style={{
        fontFamily:
          "Geist Sans, Inter, Avenir Next, Segoe UI, sans-serif",
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,#111827_0%,#050505_45%,#000000_100%)]" />
      <motion.div className="pointer-events-none absolute inset-0" style={{ backgroundImage: cursorGlow }} />
      <div className="pointer-events-none absolute inset-0 opacity-30 mix-blend-screen" style={noiseStyle} />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[45vh] bg-[radial-gradient(circle_at_50%_0%,rgba(125,211,252,0.14)_0%,rgba(0,0,0,0)_70%)]" />

      <div className="relative z-10 mx-auto max-w-7xl px-6 pb-24 pt-8 md:px-10 lg:px-14">
        <section className="flex min-h-[95vh] flex-col items-center justify-center text-center [mask-image:linear-gradient(to_bottom,black_74%,transparent)]">
          <Reveal className="inline-flex rounded-full border border-white/15 bg-white/5 px-4 py-2 text-[11px] uppercase tracking-[0.2em] text-zinc-300 backdrop-blur-md">
            Galactic Workspace Intelligence
          </Reveal>

          <Reveal delay={0.08} className="mt-8 max-w-5xl">
            <h1 className="text-balance text-5xl font-semibold leading-[0.88] tracking-[-0.05em] text-white sm:text-6xl md:text-7xl lg:text-8xl">
              Build operations that feel
              <span className="block bg-gradient-to-r from-sky-200 via-cyan-300 to-blue-400 bg-clip-text text-transparent">
                interstellar.
              </span>
            </h1>
          </Reveal>

          <Reveal delay={0.14} className="mt-7 max-w-2xl">
            <p className="text-pretty text-base leading-[1.45] tracking-[-0.01em] text-zinc-300 md:text-lg">
              A high-fidelity, galactic reimagining of Igloo-style product storytelling with precision motion, deep contrast, and composable bento intelligence modules.
            </p>
          </Reveal>

          <Reveal delay={0.2} className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <MagneticButton size="lg" className="shadow-[0_0_0_1px_rgba(125,211,252,0.35),0_12px_36px_rgba(56,189,248,0.35)]">
              Start Mission
            </MagneticButton>
            <Button size="lg" variant="outline">
              Preview Command Deck
            </Button>
          </Reveal>

          <Reveal delay={0.26} className="mt-12 grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label="Latency" value="42ms" />
            <Stat label="Automation" value="96.2%" />
            <Stat label="Deploy Window" value="2.3x Faster" />
          </Reveal>
        </section>

        <ScrollScaleSection className="mt-8">
          <div className="rounded-[2rem] border border-white/10 bg-[#0A0A0A]/80 p-4 shadow-[0_25px_80px_rgba(0,0,0,0.55)] backdrop-blur-md md:p-6">
            <Reveal>
              <h2 className="text-3xl font-semibold leading-[1.02] tracking-[-0.035em] text-white md:text-4xl">
                The Signature Bento Grid
              </h2>
            </Reveal>
            <Reveal delay={0.06}>
              <p className="mt-3 max-w-2xl text-sm leading-[1.5] tracking-[-0.01em] text-zinc-400 md:text-base">
                Variable card geometry, gradient micro-borders, and synchronized hover highlights tuned for premium product surfaces.
              </p>
            </Reveal>

            <div className="mt-6 grid auto-rows-[190px] grid-cols-1 gap-4 md:grid-cols-6">
              <BentoCard
                title="Signal Mapper"
                description="GSAP-orchestrated waveforms visualize system health in real time with continuous path flux."
                icon={<OrbitIcon />}
                className="md:col-span-4 md:row-span-2"
              >
                <GalacticSignal />
              </BentoCard>

              <BentoCard
                title="Pulse Relay"
                description="Cross-team notes, approvals, and launch checks in a single orbiting command feed."
                icon={<PulseIcon />}
                className="md:col-span-2"
              >
                <div className="space-y-2 text-xs text-zinc-300">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">Spec sync completed in Sector 7</div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">3 deployment gates auto-cleared</div>
                </div>
              </BentoCard>

              <BentoCard
                title="Temporal Forecast"
                description="Predict blockers before they happen with trend-aware sequence scoring."
                icon={<SparkIcon />}
                className="md:col-span-2"
              >
                <div className="mt-2 h-24 rounded-xl border border-white/10 bg-gradient-to-br from-cyan-300/20 via-blue-500/10 to-transparent" />
              </BentoCard>

              <BentoCard
                title="Constellation Notes"
                description="Context-rich handoffs stitched to every decision path, release, and sprint artifact."
                icon={<OrbitIcon />}
                className="md:col-span-3"
              >
                <p className="text-sm leading-relaxed tracking-[-0.01em] text-zinc-300">
                  Keep every update attached to source context so teams never lose narrative alignment during high-velocity cycles.
                </p>
              </BentoCard>

              <BentoCard
                title="Launch Envelope"
                description="Programmable checklists with spring-based confirmations for flawless rollout cadence."
                icon={<SparkIcon />}
                className="md:col-span-3"
              >
                <div className="flex h-full items-end">
                  <div className="h-20 w-full rounded-xl border border-white/10 bg-[linear-gradient(120deg,rgba(56,189,248,0.24),rgba(34,211,238,0.04),rgba(125,211,252,0.2))]" />
                </div>
              </BentoCard>
            </div>
          </div>
        </ScrollScaleSection>

        <ScrollScaleSection className="mt-20">
          <div className="rounded-[2rem] border border-white/10 bg-[#0A0A0A]/70 p-8 backdrop-blur-md [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]">
            <Reveal>
              <h3 className="text-3xl font-semibold leading-[1] tracking-[-0.035em] text-white md:text-5xl">
                Mission-grade velocity, human-grade clarity.
              </h3>
            </Reveal>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              <Reveal className="rounded-2xl border border-white/10 bg-black/45 p-5" delay={0.05}>
                <p className="text-sm uppercase tracking-[0.16em] text-zinc-500">01</p>
                <p className="mt-3 text-lg font-medium tracking-[-0.02em]">Plan in constellations</p>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400">Map initiatives as linked stars so teams can see dependencies before they become blockers.</p>
              </Reveal>

              <Reveal className="rounded-2xl border border-white/10 bg-black/45 p-5" delay={0.1}>
                <p className="text-sm uppercase tracking-[0.16em] text-zinc-500">02</p>
                <p className="mt-3 text-lg font-medium tracking-[-0.02em]">Execute with gravity</p>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400">Spring-driven interactions pull attention to the next best action without visual noise.</p>
              </Reveal>

              <Reveal className="rounded-2xl border border-white/10 bg-black/45 p-5" delay={0.15}>
                <p className="text-sm uppercase tracking-[0.16em] text-zinc-500">03</p>
                <p className="mt-3 text-lg font-medium tracking-[-0.02em]">Ship beyond horizon</p>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400">Operational telemetry and launch confidence stay fused from kickoff through release.</p>
              </Reveal>
            </div>
          </div>
        </ScrollScaleSection>
      </div>
    </main>
  );
}
