"use client";

import { useEffect, useRef, useState } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";

import { buildApiUrl } from "@/lib/api/client";

type CreateSessionResponse = {
  ok: boolean;
  sessionId?: string;
  shell?: string;
  cwd?: string;
  error?: string;
};

type OutputResponse = {
  ok: boolean;
  chunks?: string[];
  cursor?: number;
  closed?: boolean;
  exitCode?: number | null;
  error?: string;
};

export function TerminalPanel() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  const sessionIdRef = useRef<string | null>(null);
  const cursorRef = useRef<number>(0);

  const inputBufferRef = useRef<string>("");
  const pollInFlightRef = useRef<boolean>(false);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputFlushTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const disposeRef = useRef<boolean>(false);

  const [status, setStatus] = useState<string>("Connecting...");

  useEffect(() => {
    const terminal = new Terminal({
      fontSize: 13,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      convertEol: true,
      cursorBlink: true,
      theme: {
        background: "#070707",
        foreground: "#d4d4d8",
        cursor: "#7dd3fc",
        black: "#18181b",
        brightBlack: "#52525b",
        red: "#f87171",
        brightRed: "#fca5a5",
        green: "#4ade80",
        brightGreen: "#86efac",
        yellow: "#facc15",
        brightYellow: "#fde047",
        blue: "#60a5fa",
        brightBlue: "#93c5fd",
        magenta: "#f472b6",
        brightMagenta: "#f9a8d4",
        cyan: "#22d3ee",
        brightCyan: "#67e8f9",
        white: "#e4e4e7",
        brightWhite: "#fafafa",
      },
      allowProposedApi: false,
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);

    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;

    if (containerRef.current) {
      terminal.open(containerRef.current);
      fitAddon.fit();
    }

    terminal.writeln("[terminal] initializing session...");

    const onResize = () => {
      fitAddonRef.current?.fit();
    };

    const resizeObserver =
      containerRef.current && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(onResize)
        : null;

    if (containerRef.current && resizeObserver) {
      resizeObserver.observe(containerRef.current);
    }

    const dataDisposable = terminal.onData((data) => {
      inputBufferRef.current += data;
    });

    async function createSession() {
      try {
        const response = await fetch(buildApiUrl("/api/terminal/session"), {
          method: "POST",
        });

        const payload = (await response.json()) as CreateSessionResponse;

        if (!response.ok || !payload.ok || !payload.sessionId) {
          const message = payload.error ?? "Failed to initialize terminal session.";
          terminal.writeln(`[terminal:error] ${message}`);
          setStatus("Failed to connect");
          return;
        }

        sessionIdRef.current = payload.sessionId;
        setStatus(`Connected (${payload.shell ?? "shell"})`);

        terminal.writeln(
          `[terminal] connected to ${payload.shell ?? "shell"} in ${payload.cwd ?? "workspace"}`
        );

        pollTimerRef.current = setInterval(async () => {
          if (!sessionIdRef.current || pollInFlightRef.current || disposeRef.current) {
            return;
          }

          pollInFlightRef.current = true;

          try {
            const outputResponse = await fetch(
              buildApiUrl(`/api/terminal/session/${sessionIdRef.current}/output?cursor=${cursorRef.current}`),
              {
                cache: "no-store",
              }
            );

            const outputPayload = (await outputResponse.json()) as OutputResponse;
            if (!outputResponse.ok || !outputPayload.ok) {
              return;
            }

            if (outputPayload.chunks?.length) {
              for (const chunk of outputPayload.chunks) {
                terminal.write(chunk);
              }
            }

            if (typeof outputPayload.cursor === "number") {
              cursorRef.current = outputPayload.cursor;
            }

            if (outputPayload.closed) {
              setStatus("Disconnected");
            }
          } finally {
            pollInFlightRef.current = false;
          }
        }, 120);

        inputFlushTimerRef.current = setInterval(async () => {
          if (!sessionIdRef.current || disposeRef.current) {
            return;
          }

          const buffered = inputBufferRef.current;
          if (!buffered) {
            return;
          }

          inputBufferRef.current = "";

          await fetch(buildApiUrl(`/api/terminal/session/${sessionIdRef.current}/input`), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ input: buffered }),
          });
        }, 30);
      } catch (error) {
        const message =
          typeof error === "object" && error !== null && "message" in error
            ? String((error as { message?: string }).message)
            : "Unknown terminal bootstrap error.";

        terminal.writeln(`[terminal:error] ${message}`);
        setStatus("Failed to connect");
      }
    }

    void createSession();

    return () => {
      disposeRef.current = true;

      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }

      if (inputFlushTimerRef.current) {
        clearInterval(inputFlushTimerRef.current);
      }

      const currentSession = sessionIdRef.current;
      if (currentSession) {
        void fetch(buildApiUrl(`/api/terminal/session/${currentSession}`), {
          method: "DELETE",
          keepalive: true,
        });
      }

      dataDisposable.dispose();
      resizeObserver?.disconnect();
      terminal.dispose();
    };
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-9 items-center justify-between border-b border-white/10 bg-black/60 px-3 text-xs tracking-[0.02em]">
        <span className="text-zinc-400">Interactive Terminal</span>
        <span className="text-zinc-500">{status}</span>
      </div>
      <div ref={containerRef} className="h-full min-h-0 w-full bg-[#070707]" />
    </div>
  );
}
