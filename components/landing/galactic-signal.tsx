"use client";

import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";

export function GalacticSignal() {
  const rootRef = useRef<SVGSVGElement | null>(null);
  const streamPathRef = useRef<SVGPathElement | null>(null);
  const ringRef = useRef<SVGGElement | null>(null);
  const pulseRef = useRef<SVGCircleElement | null>(null);

  useLayoutEffect(() => {
    if (!rootRef.current) {
      return;
    }

    const context = gsap.context(() => {
      if (ringRef.current) {
        gsap.to(ringRef.current, {
          rotation: 360,
          transformOrigin: "50% 50%",
          duration: 30,
          repeat: -1,
          ease: "none",
        });
      }

      if (streamPathRef.current) {
        const streamLength = streamPathRef.current.getTotalLength();

        gsap.set(streamPathRef.current, {
          strokeDasharray: streamLength,
          strokeDashoffset: streamLength,
        });

        gsap.to(streamPathRef.current, {
          strokeDashoffset: 0,
          duration: 2.4,
          repeat: -1,
          yoyo: true,
          ease: "power2.inOut",
        });
      }

      if (pulseRef.current) {
        gsap.fromTo(
          pulseRef.current,
          { scale: 0.84, opacity: 0.25 },
          {
            scale: 1.35,
            opacity: 0.08,
            duration: 2,
            repeat: -1,
            ease: "sine.inOut",
            transformOrigin: "50% 50%",
          }
        );
      }
    }, rootRef);

    return () => context.revert();
  }, []);

  return (
    <div className="relative h-full min-h-[220px] w-full overflow-hidden rounded-2xl border border-white/10 bg-black/60">
      <svg
        ref={rootRef}
        viewBox="0 0 320 220"
        className="h-full w-full"
        role="img"
        aria-label="Animated galactic signal"
      >
        <defs>
          <radialGradient id="signal-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.8" />
            <stop offset="65%" stopColor="#38bdf8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="signal-stream" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="50%" stopColor="#7dd3fc" stopOpacity="1" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect width="320" height="220" fill="#020617" />
        <circle ref={pulseRef} cx="160" cy="110" r="44" fill="url(#signal-core)" />

        <g ref={ringRef} opacity="0.6">
          <circle cx="160" cy="110" r="34" fill="none" stroke="#38bdf8" strokeOpacity="0.38" />
          <circle cx="160" cy="110" r="58" fill="none" stroke="#22d3ee" strokeOpacity="0.25" />
          <circle cx="160" cy="110" r="84" fill="none" stroke="#60a5fa" strokeOpacity="0.18" />
        </g>

        <path
          ref={streamPathRef}
          d="M28 176C84 160 84 68 160 110C236 152 236 60 292 44"
          fill="none"
          stroke="url(#signal-stream)"
          strokeWidth="3"
          strokeLinecap="round"
        />

        <circle cx="28" cy="176" r="3" fill="#7dd3fc" />
        <circle cx="292" cy="44" r="3" fill="#7dd3fc" />
      </svg>
    </div>
  );
}
