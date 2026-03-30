"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type RefObject,
} from "react";

type Theme = "arctic" | "cyber" | "void" | "aurora";

interface ThemeConfig {
  bg: string;
  radialGlow: string;
  accent: string;
  accentRgb: [number, number, number];
  cold: string;
  label: string;
}

interface Lang {
  label: string;
  nx: number;
  ny: number;
}

interface Particle {
  angle: number;
  row: number;
  speed: number;
  size: number;
  alpha: number;
  ring: number;
}

const LANGS: Lang[] = [
  { label: "Python", nx: 0.15, ny: 0.28 },
  { label: "TypeScript", nx: 0.82, ny: 0.24 },
  { label: "Rust", nx: 0.12, ny: 0.66 },
  { label: "Go", nx: 0.86, ny: 0.62 },
  { label: "C++", nx: 0.49, ny: 0.1 },
  { label: "Java", nx: 0.5, ny: 0.9 },
];

const AI_MESSAGES = [
  "AI > Analyzing your codebase...",
  "AI > Compiling Python to WASM...",
  "AI > LLM context ready.",
  "AI > Rust borrow check clean.",
  "AI > Go runtime verified.",
  "AI > Generating test cases...",
  "AI > TypeScript types resolved.",
  "AI > C++ optimizations applied.",
];

const THEMES: Record<Theme, ThemeConfig> = {
  arctic: {
    bg: "#060709",
    radialGlow:
      "radial-gradient(ellipse 60% 55% at 50% 38%, #0f1c2a, #080d14 55%, #060709)",
    accent: "#9eb8d4",
    accentRgb: [158, 184, 212],
    cold: "#c8dce8",
    label: "Arctic",
  },
  cyber: {
    bg: "#05080c",
    radialGlow:
      "radial-gradient(ellipse 60% 55% at 50% 38%, #071812, #040c0a 55%, #05080c)",
    accent: "#00ffe7",
    accentRgb: [0, 255, 231],
    cold: "#b4fff8",
    label: "Cyber",
  },
  void: {
    bg: "#07060e",
    radialGlow:
      "radial-gradient(ellipse 60% 55% at 50% 38%, #16103a, #0c0820 55%, #07060e)",
    accent: "#a78bfa",
    accentRgb: [167, 139, 250],
    cold: "#ddd6fe",
    label: "Void",
  },
  aurora: {
    bg: "#040b06",
    radialGlow:
      "radial-gradient(ellipse 60% 55% at 50% 38%, #0a2214, #050e08 55%, #040b06)",
    accent: "#4ade80",
    accentRgb: [74, 222, 128],
    cold: "#bbf7d0",
    label: "Aurora",
  },
};

const THEME_KEYS = Object.keys(THEMES) as Theme[];

function lerpRGB(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function useParticles(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  w: number,
  h: number,
  targetRgb: [number, number, number],
  mouseRef: RefObject<{ x: number; y: number }>
) {
  const parts = useRef<Particle[]>([]);
  const fromRgb = useRef<[number, number, number]>([...targetRgb]);
  const curRgb = useRef<[number, number, number]>([...targetRgb]);
  const lt = useRef(1);
  const prevTgt = useRef(targetRgb);
  const raf = useRef(0);

  useEffect(() => {
    const rings = 4;
    const perRing = 130;
    parts.current = [];

    for (let r = 0; r < rings; r += 1) {
      for (let i = 0; i < perRing; i += 1) {
        parts.current.push({
          angle: (i / perRing) * Math.PI * 2 + Math.random() * 0.04,
          row: Math.floor(Math.random() * 28),
          speed: (r === 1 ? -1 : 1) * (0.00055 + Math.random() * 0.00045),
          size: 0.7 + Math.random() * 1.4,
          alpha: 0.1 + Math.random() * 0.8,
          ring: r,
        });
      }
    }
  }, [w, h]);

  useEffect(() => {
    if (targetRgb !== prevTgt.current) {
      fromRgb.current = [...curRgb.current] as [number, number, number];
      lt.current = 0;
      prevTgt.current = targetRgb;
    }
  }, [targetRgb]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !w || !h) {
      return;
    }

    const maybeCtx = canvas.getContext("2d");
    if (!maybeCtx) {
      return;
    }
    const ctx: CanvasRenderingContext2D = maybeCtx;

    const cx = w / 2;
    const cy = h / 2;
    const baseR = Math.min(w, h) * 0.42;
    const tubeR = Math.min(w, h) * 0.11;

    function frame() {
      ctx.clearRect(0, 0, w, h);
      lt.current = Math.min(1, lt.current + 0.022);
      curRgb.current = lerpRGB(fromRgb.current, targetRgb, lt.current);
      const [r, g, b] = curRgb.current;

      const mx = (mouseRef.current.x - 0.5) * 30;
      const my = (mouseRef.current.y - 0.5) * 16;

      for (const p of parts.current) {
        p.angle += p.speed;
        const rScale = 0.68 + p.ring * 0.18;
        const ta = (p.row / 28 - 0.5) * Math.PI * 0.55;
        const mr = baseR * rScale;

        const x = cx + (mr + tubeR * Math.cos(ta)) * Math.cos(p.angle) + mx;
        const y =
          cy +
          (mr + tubeR * Math.cos(ta)) * Math.sin(p.angle) * 0.3 +
          tubeR * Math.sin(ta) * 0.55 +
          my;

        const depth = 0.3 + 0.7 * (Math.sin(p.angle + Math.PI) * 0.5 + 0.5);
        const dx = x - cx;
        const dy = y - cy;
        const centerDistance = Math.sqrt(dx * dx + dy * dy);
        const centerBoost = Math.max(0.45, 1.35 - centerDistance / 220);
        const a = p.alpha * depth * centerBoost;

        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(2)})`;
        ctx.fill();

        if (p.alpha > 0.65 && depth > 0.6) {
          ctx.beginPath();
          ctx.arc(x, y, p.size * 2.2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${r},${g},${b},${(a * 0.1).toFixed(2)})`;
          ctx.fill();
        }
      }

      raf.current = requestAnimationFrame(frame);
    }

    raf.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf.current);
  }, [canvasRef, w, h, targetRgb, mouseRef]);
}

function IceShard({ theme, mini = false }: { theme: Theme; mini?: boolean }) {
  const t = THEMES[theme];
  const pts = "80,0 148,55 155,130 120,185 80,210 40,185 5,130 12,55";
  const sid = useId().replace(/:/g, "");

  const g1 = `sg1-${sid}`;
  const g2 = `sg2-${sid}`;
  const g3 = `sg3-${sid}`;
  const cp = `scp-${sid}`;

  return (
    <svg
      viewBox="0 0 160 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      overflow="visible"
      style={{ width: "100%", height: "100%" }}
    >
      <defs>
        <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={t.cold} stopOpacity="0.9" />
          <stop offset="35%" stopColor={t.accent} stopOpacity="0.7" />
          <stop offset="65%" stopColor="#2a3a50" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#060a12" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id={g2} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#0a1820" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={g3} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#ff6b6b" stopOpacity="0.06" />
          <stop offset="50%" stopColor={t.accent} stopOpacity="0.2" />
          <stop offset="100%" stopColor="#6bffee" stopOpacity="0.06" />
        </linearGradient>
        <clipPath id={cp}>
          <polygon points={pts} />
        </clipPath>
      </defs>

      <polygon points={pts} fill={`url(#${g1})`} opacity="0.92" />
      <polygon points={pts} fill={`url(#${g2})`} />
      <polygon points={pts} fill={`url(#${g3})`} opacity="0.7" />

      <g clipPath={`url(#${cp})`} stroke="rgba(200,220,235,.1)" strokeWidth=".6" fill="none">
        <line x1="80" y1="0" x2="5" y2="130" />
        <line x1="80" y1="0" x2="155" y2="130" />
        <line x1="80" y1="0" x2="80" y2="210" />
      </g>

      <polygon points={pts} fill="none" stroke="rgba(200,220,235,.28)" strokeWidth="0.8" />
    </svg>
  );
}

function LanguageIcicle({
  label,
  left,
  top,
  theme,
  active,
}: {
  label: string;
  left: number;
  top: number;
  theme: Theme;
  active: boolean;
}) {
  const t = THEMES[theme];

  return (
    <div
      style={{
        position: "absolute",
        left: `${left * 100}%`,
        top: `${top * 100}%`,
        transform: "translate(-50%, -50%)",
        zIndex: 18,
        width: 90,
        pointerEvents: "none",
        textAlign: "center",
      }}
    >
      <div
        style={{
          marginInline: "auto",
          width: 40,
          height: 56,
          filter: active ? `drop-shadow(0 0 16px ${t.accent}66)` : "none",
          opacity: active ? 1 : 0.75,
          transition: "filter 0.35s, opacity 0.35s",
        }}
      >
        <IceShard theme={theme} mini />
      </div>
      <p
        style={{
          marginTop: -2,
          fontFamily: "var(--font-barlow-condensed), sans-serif",
          fontWeight: 400,
          fontSize: 10,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          color: active ? t.cold : `${t.cold}77`,
          textShadow: active ? `0 0 16px ${t.accent}55` : "none",
          transition: "color 0.35s, text-shadow 0.35s",
        }}
      >
        {label}
      </p>
    </div>
  );
}

export function AntigravityScene({
  variant = "section",
  defaultTheme = "arctic",
}: {
  variant?: "section" | "background";
  defaultTheme?: Theme;
}) {
  const isBackground = variant === "background";

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: 0.5, y: 0.5 });
  const shardRef = useRef<HTMLAnchorElement>(null);

  const [theme, setTheme] = useState<Theme>(defaultTheme);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [activeNode, setActiveNode] = useState(0);
  const [aiText, setAiText] = useState(AI_MESSAGES[0]);

  const t = THEMES[theme];

  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });

    if (rootRef.current) {
      observer.observe(rootRef.current);
    }

    return () => observer.disconnect();
  }, []);

  useParticles(canvasRef, size.w, size.h, t.accentRgb, mouseRef);

  const handleMouseMove = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      const rect = event.currentTarget.getBoundingClientRect();
      const mx = (event.clientX - rect.left) / rect.width;
      const my = (event.clientY - rect.top) / rect.height;
      mouseRef.current = { x: mx, y: my };

      if (shardRef.current) {
        shardRef.current.style.transform = `translate(-50%,-52%) perspective(600px) rotateX(${(my - 0.5) * 10}deg) rotateY(${(mx - 0.5) * -14}deg)`;
      }
    },
    []
  );

  const handleMouseLeave = useCallback(() => {
    mouseRef.current = { x: 0.5, y: 0.5 };
    if (shardRef.current) {
      shardRef.current.style.transform = "translate(-50%,-52%)";
    }
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setActiveNode((value) => (value + 1) % LANGS.length);
    }, 1900);

    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setAiText(AI_MESSAGES[Math.floor(Math.random() * AI_MESSAGES.length)]);
    }, 2600);

    return () => clearInterval(id);
  }, []);

  const lines = useMemo(
    () =>
      LANGS.map((lang, i) => ({
        x1: lang.nx * size.w,
        y1: lang.ny * size.h,
        x2: size.w / 2,
        y2: size.h * 0.48,
        active: i === activeNode,
      })),
    [size, activeNode]
  );

  const themeButtonStyle = (k: Theme): CSSProperties => ({
    fontFamily: "var(--font-barlow-condensed), sans-serif",
    fontWeight: 300,
    fontSize: 9,
    letterSpacing: "0.25em",
    textTransform: "uppercase",
    padding: "4px 13px",
    borderRadius: 1,
    cursor: "pointer",
    border: `1px solid ${k === theme ? `${t.accent}88` : `${t.accent}22`}`,
    background: k === theme ? `${t.accent}12` : "transparent",
    color: k === theme ? t.cold : `${t.cold}44`,
    transition: "all 0.35s",
  });

  return (
    <div
      ref={rootRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        height: isBackground ? "100vh" : 640,
        minHeight: 560,
        background: t.bg,
        transition: "background 0.8s",
        fontFamily: "var(--font-barlow-condensed), sans-serif",
      }}
    >
      <div style={{ position: "absolute", inset: 0, background: t.radialGlow, transition: "background 0.8s" }} />

      {[
        ["55%", 300, "5%", "20%", "0s", "14s"],
        ["40%", 200, "20%", "55%", "5s", "18s"],
        ["30%", 180, "0%", "10%", "9s", "22s"],
      ].map(([w, h, top, left, delay, dur], i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            width: w as string,
            height: h as number,
            top: top as string,
            left: left as string,
            borderRadius: "50%",
            background: `radial-gradient(ellipse, ${t.accent}18 0%, transparent 70%)`,
            filter: "blur(80px)",
            pointerEvents: "none",
            animation: `avFloat ${dur} ease-in-out ${delay} infinite`,
            transition: "background 0.8s",
          }}
        />
      ))}

      <canvas
        ref={canvasRef}
        width={size.w}
        height={size.h}
        style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 2 }}
      />

      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 40,
          opacity: 0.055,
          pointerEvents: "none",
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23n)'/%3E%3C/svg%3E\")",
          backgroundSize: "300px 300px",
        }}
      />

      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 30,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "22px 32px",
        }}
      >
        <div
          style={{
            fontWeight: 300,
            fontSize: 13,
            letterSpacing: "0.35em",
            textTransform: "uppercase",
            color: `${t.cold}b0`,
            transition: "color 0.6s",
          }}
        >
          Compile<span style={{ fontWeight: 600, color: t.cold }}>X</span>
        </div>

        <div style={{ display: "flex", gap: 4 }}>
          {THEME_KEYS.map((k) => (
            <button key={k} onClick={() => setTheme(k)} style={themeButtonStyle(k)}>
              {THEMES[k].label}
            </button>
          ))}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          top: "13%",
          left: 0,
          right: 0,
          zIndex: 20,
          textAlign: "center",
          pointerEvents: "none",
          paddingInline: 12,
        }}
      >
        <div
          style={{
            fontWeight: 300,
            fontSize: 10,
            letterSpacing: "0.45em",
            textTransform: "uppercase",
            color: `${t.accent}88`,
            marginBottom: 12,
            transition: "color 0.6s",
          }}
        >
          Multi-language compiler and AI-powered IDE
        </div>

        <div
          style={{
            fontFamily: "var(--font-barlow), sans-serif",
            fontWeight: 300,
            fontSize: "clamp(26px, 4.5vw, 52px)",
            color: `${t.cold}e8`,
            lineHeight: 1.05,
            transition: "color 0.6s",
          }}
        >
          Code in any language.
          <br />
          <span
            style={{
              fontWeight: 600,
              color: `${t.accent}99`,
              transition: "color 0.6s",
            }}
          >
            Think with AI.
          </span>
        </div>

        <div style={{ marginTop: 22, pointerEvents: "auto", display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <Link
            href="/ide"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              border: `1px solid ${t.accent}66`,
              background: `${t.accent}10`,
              color: t.cold,
              fontFamily: "var(--font-space-mono), monospace",
              fontSize: 11,
              letterSpacing: "0.1em",
              padding: "10px 16px",
              textTransform: "uppercase",
              textDecoration: "none",
            }}
          >
            Enter IDE
          </Link>

          <Link
            href="/landing"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              border: `1px solid ${t.accent}33`,
              background: "transparent",
              color: `${t.cold}cc`,
              fontFamily: "var(--font-space-mono), monospace",
              fontSize: 11,
              letterSpacing: "0.1em",
              padding: "10px 16px",
              textTransform: "uppercase",
              textDecoration: "none",
            }}
          >
            Landing Route
          </Link>
        </div>
      </div>

      <svg
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: 6,
        }}
      >
        {lines.map((line, i) => (
          <line
            key={i}
            x1={line.x1}
            y1={line.y1}
            x2={line.x2}
            y2={line.y2}
            stroke={line.active ? `${t.accent}33` : `${t.accent}0c`}
            strokeWidth="1"
            style={{ transition: "stroke 0.5s" }}
          />
        ))}
      </svg>

      {LANGS.map((lang, i) => (
        <LanguageIcicle
          key={lang.label}
          label={lang.label}
          left={lang.nx}
          top={lang.ny}
          theme={theme}
          active={i === activeNode}
        />
      ))}

      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 560,
          height: 560,
          transform: "translate(-50%, -52%)",
          borderRadius: "50%",
          pointerEvents: "none",
          zIndex: 8,
          background: `radial-gradient(circle, ${t.accent}22 0%, ${t.accent}12 30%, ${t.accent}08 50%, transparent 70%)`,
          filter: "blur(24px)",
          animation: "coreBreath 6.4s ease-in-out infinite",
          transition: "background 0.6s",
        }}
      />

      <Link
        href="/ide"
        ref={shardRef}
        aria-label="Open main IDE"
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -52%)",
          zIndex: 10,
          pointerEvents: "auto",
          cursor: "pointer",
          textDecoration: "none",
          transition: "transform 0.3s cubic-bezier(.25,.46,.45,.94)",
        }}
      >
        <div style={{ width: 160, height: 220, animation: "shardFloat 6s ease-in-out infinite" }}>
          <IceShard theme={theme} />
        </div>

        <div
          style={{
            position: "absolute",
            bottom: -28,
            left: "50%",
            transform: "translateX(-50%)",
            width: 130,
            height: 52,
            borderRadius: "65px 65px 0 0",
            background: `linear-gradient(170deg, ${t.cold}18, ${t.accent}14 35%, #1a2a3a 70%, #0a1220)`,
            boxShadow: `inset 0 8px 20px ${t.cold}10, 0 0 40px ${t.accent}18`,
            overflow: "hidden",
            transition: "background 0.8s",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage:
                "repeating-linear-gradient(0deg,transparent,transparent 12px,rgba(255,255,255,.03) 12px,rgba(255,255,255,.03) 13px)",
            }}
          />

          <div
            style={{
              position: "absolute",
              top: 6,
              left: "10%",
              width: "80%",
              height: 1.5,
              background: `linear-gradient(90deg,transparent,#ff6b6b18,${t.accent}55,#6bffee18,transparent)`,
              filter: "blur(1px)",
              animation: "aberr 7s ease-in-out infinite",
            }}
          />

          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              height: 1,
              background: `linear-gradient(90deg,transparent,${t.accent}66,transparent)`,
              animation: "dscan 2.8s linear infinite",
            }}
          />

          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: "50%",
              transform: "translateX(-50%)",
              width: 26,
              height: 24,
              borderRadius: "13px 13px 0 0",
              background: "#040810",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: `radial-gradient(circle, ${t.accent}99, transparent 70%)`,
                animation: "eg 2.8s ease-in-out infinite",
              }}
            />
          </div>
        </div>

        <div
          style={{
            position: "absolute",
            bottom: -38,
            left: "50%",
            transform: "translateX(-50%)",
            width: 200,
            height: 12,
            borderRadius: "50%",
            background: `linear-gradient(180deg,${t.accent}30,#0a1220)`,
            filter: "blur(2px)",
          }}
        />
      </Link>

      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 30,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 32px",
          borderTop: `1px solid ${t.accent}10`,
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
          <div
            style={{
              width: 5,
              height: 5,
              borderRadius: "50%",
              background: t.accent,
              boxShadow: `0 0 6px ${t.accent}`,
              animation: "aiDot 1.6s ease-in-out infinite",
              flexShrink: 0,
              transition: "background 0.6s",
            }}
          />
          <span
            style={{
              fontFamily: "var(--font-space-mono), monospace",
              fontSize: 8,
              letterSpacing: "0.14em",
              color: `${t.accent}88`,
              transition: "color 0.6s",
            }}
          >
            {aiText}
          </span>
        </div>

        <div style={{ display: "flex", gap: 28, alignItems: "center" }}>
          {[
            { v: "8+", l: "Languages" },
            { v: "INF", l: "Compilations" },
            { v: "LLM", l: "AI Powered" },
          ].flatMap((s, i, arr) => [
            <div key={s.l} style={{ textAlign: "right" }}>
              <span
                style={{
                  fontWeight: 400,
                  fontSize: 14,
                  letterSpacing: "0.08em",
                  color: `${t.cold}cc`,
                  display: "block",
                  transition: "color 0.6s",
                }}
              >
                {s.v}
              </span>
              <span
                style={{
                  fontWeight: 300,
                  fontSize: 8,
                  letterSpacing: "0.22em",
                  textTransform: "uppercase",
                  color: `${t.accent}55`,
                  display: "block",
                  transition: "color 0.6s",
                }}
              >
                {s.l}
              </span>
            </div>,
            ...(i < arr.length - 1
              ? [
                  <div
                    key={`s${i}`}
                    style={{ width: 1, height: 24, background: `${t.accent}18` }}
                  />,
                ]
              : []),
          ])}
        </div>
      </div>

      <style>{`
        @keyframes avFloat {
          0%   { opacity:0; transform:translateY(0) scaleX(1); }
          20%  { opacity:1; }
          50%  { transform:translateY(-20px) scaleX(1.08); }
          70%  { opacity:.7; }
          100% { opacity:0; transform:translateY(0) scaleX(1); }
        }
        @keyframes shardFloat {
          0%,100% { transform:translateY(0) rotate(-.5deg); }
          50%     { transform:translateY(-14px) rotate(.5deg); }
        }
        @keyframes aberr {
          0%,100% { opacity:.5; transform:scaleX(1); }
          50%     { opacity:1; transform:scaleX(1.05); }
        }
        @keyframes dscan {
          0%   { top:-2px; opacity:0; }
          4%   { opacity:1; }
          96%  { opacity:.4; }
          100% { top:102%; opacity:0; }
        }
        @keyframes eg {
          0%,100% { transform:scale(1); opacity:.5; }
          50%     { transform:scale(1.6); opacity:1; }
        }
        @keyframes aiDot {
          0%,100% { opacity:1; transform:scale(1); }
          50%     { opacity:.3; transform:scale(.6); }
        }
        @keyframes coreBreath {
          0%, 100% { transform:translate(-50%, -52%) scale(0.96); opacity:0.72; }
          50%      { transform:translate(-50%, -52%) scale(1.06); opacity:1; }
        }
      `}</style>
    </div>
  );
}
