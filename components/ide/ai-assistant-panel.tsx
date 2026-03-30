"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { buildApiUrl } from "@/lib/api/client";
import { cn } from "@/lib/utils";

type AiTask = "check" | "fix" | "optimize" | "generate-tests" | "codegen";
type ProviderOption = "auto" | "openai" | "gemini" | "openrouter";

type ActiveFile = {
  name: string;
  path: string;
  language: string;
  content: string;
};

type UsageSummary = {
  totals: {
    requests: number;
    success: number;
    failed: number;
    tokensIn: number;
    tokensOut: number;
    tokensTotal: number;
  };
};

type ProviderStatus = {
  name: "openai" | "gemini" | "openrouter";
  configured: boolean;
  defaultModels: string[];
};

type AuditEvent = {
  timestamp: string;
  route: string;
  task: string;
  provider?: string;
  model?: string;
  success: boolean;
  error?: string;
  durationMs: number;
};

const taskLabelMap: Record<AiTask, string> = {
  check: "Check",
  fix: "Fix",
  optimize: "Optimize",
  "generate-tests": "Generate Tests",
  codegen: "Codegen",
};

function extractCodeSuggestion(content: string): string | null {
  const matches = [...content.matchAll(/```(?:[a-zA-Z0-9_+-]+)?\n([\s\S]*?)```/g)];
  if (!matches.length) {
    return null;
  }

  const biggest = matches
    .map((match) => (match[1] ?? "").trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)[0];

  return biggest || null;
}

export function AiAssistantPanel({
  activeFile,
  onApplySuggestion,
  onLog,
}: {
  activeFile?: ActiveFile;
  onApplySuggestion: (nextCode: string, task: AiTask) => void;
  onLog?: (line: string) => void;
}) {
  const [apiKey, setApiKey] = useState<string>("");
  const [task, setTask] = useState<AiTask>("check");
  const [provider, setProvider] = useState<ProviderOption>("auto");
  const [instruction, setInstruction] = useState<string>("");
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isLoadingUsage, setIsLoadingUsage] = useState<boolean>(false);
  const [responseText, setResponseText] = useState<string>("");
  const [lastError, setLastError] = useState<string>("");
  const [usageSummary, setUsageSummary] = useState<UsageSummary | null>(null);
  const [lastProvider, setLastProvider] = useState<string>("-");
  const [lastModel, setLastModel] = useState<string>("-");
  const [providerStatus, setProviderStatus] = useState<ProviderStatus[]>([]);
  const [isLoadingProviders, setIsLoadingProviders] = useState<boolean>(false);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [isLoadingAudit, setIsLoadingAudit] = useState<boolean>(false);
  const [lastAttempts, setLastAttempts] = useState<Array<{ provider: string; error?: string }>>([]);

  const suggestedCode = useMemo(() => extractCodeSuggestion(responseText), [responseText]);

  useEffect(() => {
    const stored = window.localStorage.getItem("compilex.ai.apiKey") ?? "";
    setApiKey(stored);
  }, []);

  useEffect(() => {
    window.localStorage.setItem("compilex.ai.apiKey", apiKey);
  }, [apiKey]);

  async function loadProviders() {
    if (!apiKey.trim()) {
      setLastError("Set your x-api-key first.");
      return;
    }

    setIsLoadingProviders(true);

    try {
      const response = await fetch(buildApiUrl("/api/ai/models"), {
        headers: {
          "x-api-key": apiKey.trim(),
        },
      });

      const payload = (await response.json()) as
        | { ok: true; providers: ProviderStatus[] }
        | { ok: false; error?: string };

      if (!response.ok || !payload.ok) {
        const message = "error" in payload && payload.error ? payload.error : "Failed to load providers.";
        setLastError(message);
        return;
      }

      setProviderStatus(payload.providers);
      setLastError("");
    } catch (error) {
      const message =
        typeof error === "object" && error !== null && "message" in error
          ? String((error as { message?: string }).message)
          : "Unexpected provider loading error.";
      setLastError(message);
    } finally {
      setIsLoadingProviders(false);
    }
  }

  async function runTask() {
    if (!activeFile) {
      setLastError("Open a file before running AI tasks.");
      return;
    }

    if (!apiKey.trim()) {
      setLastError("Set your x-api-key first.");
      return;
    }

    setIsRunning(true);
    setLastError("");

    try {
      const response = await fetch(buildApiUrl(`/api/ai/${task}`), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey.trim(),
        },
        body: JSON.stringify({
          language: activeFile.language,
          code: activeFile.content,
          instruction: instruction.trim() || undefined,
          provider: provider === "auto" ? undefined : provider,
        }),
      });

      const payload = (await response.json()) as
        | {
            ok: true;
            content: string;
            provider: string;
            model: string;
            reviewRequired: boolean;
          }
        | {
            ok: false;
            error?: string;
            attempts?: Array<{ provider: string; error?: string }>;
            hint?: string;
          };

      if (!response.ok || !payload.ok) {
        const message =
          "error" in payload && payload.error
            ? payload.error
            : "AI request failed.";
        const withHint = "hint" in payload && payload.hint ? `${message} ${payload.hint}` : message;
        setLastError(withHint);
        setLastAttempts("attempts" in payload && Array.isArray(payload.attempts) ? payload.attempts : []);
        onLog?.(`[ai] ${taskLabelMap[task]} failed: ${message}`);
        return;
      }

      setResponseText(payload.content);
      setLastProvider(payload.provider);
      setLastModel(payload.model);
      setLastAttempts([]);
      onLog?.(
        `[ai] ${taskLabelMap[task]} completed by ${payload.provider}/${payload.model}. Review before apply.`
      );
    } catch (error) {
      const message =
        typeof error === "object" && error !== null && "message" in error
          ? String((error as { message?: string }).message)
          : "Unexpected AI error.";
      setLastError(message);
      onLog?.(`[ai] ${taskLabelMap[task]} error: ${message}`);
    } finally {
      setIsRunning(false);
    }
  }

  async function loadUsage() {
    if (!apiKey.trim()) {
      setLastError("Set your x-api-key first.");
      return;
    }

    setIsLoadingUsage(true);

    try {
      const response = await fetch(buildApiUrl("/api/integrations/usage?limit=500"), {
        headers: {
          "x-api-key": apiKey.trim(),
        },
      });

      const payload = (await response.json()) as
        | { ok: true; summary: UsageSummary }
        | { ok: false; error?: string };

      if (!response.ok || !payload.ok) {
        const message = "error" in payload && payload.error ? payload.error : "Failed to load usage.";
        setLastError(message);
        return;
      }

      setUsageSummary(payload.summary);
      setLastError("");
    } catch (error) {
      const message =
        typeof error === "object" && error !== null && "message" in error
          ? String((error as { message?: string }).message)
          : "Unexpected usage loading error.";
      setLastError(message);
    } finally {
      setIsLoadingUsage(false);
    }
  }

  async function loadAudit() {
    if (!apiKey.trim()) {
      setLastError("Set your x-api-key first.");
      return;
    }

    setIsLoadingAudit(true);

    try {
      const response = await fetch(buildApiUrl("/api/integrations/audit?limit=30"), {
        headers: {
          "x-api-key": apiKey.trim(),
        },
      });

      const payload = (await response.json()) as
        | { ok: true; events: AuditEvent[] }
        | { ok: false; error?: string };

      if (!response.ok || !payload.ok) {
        const message = "error" in payload && payload.error ? payload.error : "Failed to load audit history.";
        setLastError(message);
        return;
      }

      setAuditEvents(payload.events);
      setLastError("");
    } catch (error) {
      const message =
        typeof error === "object" && error !== null && "message" in error
          ? String((error as { message?: string }).message)
          : "Unexpected audit loading error.";
      setLastError(message);
    } finally {
      setIsLoadingAudit(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto p-3 text-xs text-zinc-300">
      <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
        <div className="rounded border border-white/10 bg-white/[0.02] p-3">
          <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">AI Assistant</p>
          <p className="mt-1 text-zinc-400">
            Review-first mode is active. AI suggestions are never auto-applied.
          </p>

          <label className="mt-3 block text-[11px] uppercase tracking-[0.12em] text-zinc-500" htmlFor="ai-key">
            x-api-key
          </label>
          <input
            id="ai-key"
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder="COMPILEX_API_KEY"
            className="mt-1 h-9 w-full rounded-md border border-white/10 bg-black/40 px-3 text-sm outline-none ring-sky-300/40 placeholder:text-zinc-600 focus:ring-2"
          />

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div>
              <label className="text-[11px] uppercase tracking-[0.12em] text-zinc-500" htmlFor="ai-task">
                Task
              </label>
              <select
                id="ai-task"
                value={task}
                onChange={(event) => setTask(event.target.value as AiTask)}
                className="mt-1 h-9 w-full rounded-md border border-white/10 bg-black/40 px-3 text-sm outline-none ring-sky-300/40 focus:ring-2"
              >
                {Object.entries(taskLabelMap).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] uppercase tracking-[0.12em] text-zinc-500" htmlFor="ai-provider">
                Provider
              </label>
              <select
                id="ai-provider"
                value={provider}
                onChange={(event) => setProvider(event.target.value as ProviderOption)}
                className="mt-1 h-9 w-full rounded-md border border-white/10 bg-black/40 px-3 text-sm outline-none ring-sky-300/40 focus:ring-2"
              >
                <option value="auto">Auto (OpenAI → Gemini → OpenRouter)</option>
                <option value="openai">OpenAI</option>
                <option value="gemini">Gemini</option>
                <option value="openrouter">OpenRouter</option>
              </select>
            </div>
          </div>

          <label className="mt-3 block text-[11px] uppercase tracking-[0.12em] text-zinc-500" htmlFor="ai-instruction">
            Instruction (optional)
          </label>
          <textarea
            id="ai-instruction"
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="Example: focus on security and edge cases"
            className="mt-1 min-h-20 w-full rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none ring-sky-300/40 placeholder:text-zinc-600 focus:ring-2"
          />

          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={runTask} disabled={!activeFile || isRunning}>
              {isRunning ? "Running..." : `Run ${taskLabelMap[task]}`}
            </Button>
            <Button variant="outline" size="sm" onClick={loadUsage} disabled={isLoadingUsage}>
              {isLoadingUsage ? "Loading..." : "Load Usage"}
            </Button>
            <Button variant="outline" size="sm" onClick={loadProviders} disabled={isLoadingProviders}>
              {isLoadingProviders ? "Loading..." : "Load Providers"}
            </Button>
            <Button variant="outline" size="sm" onClick={loadAudit} disabled={isLoadingAudit}>
              {isLoadingAudit ? "Loading..." : "Load History"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setResponseText("");
                setLastError("");
              }}
            >
              Clear
            </Button>
          </div>

          {activeFile ? (
            <p className="mt-3 text-zinc-500">Target file: {activeFile.path}</p>
          ) : (
            <p className="mt-3 text-amber-300">Open a file to use AI workflows.</p>
          )}

          {lastError ? <p className="mt-2 text-rose-300">{lastError}</p> : null}
          {lastAttempts.length > 0 ? (
            <div className="mt-2 space-y-1 rounded border border-rose-300/30 bg-rose-500/10 p-2 text-[11px] text-rose-100">
              <p className="uppercase tracking-[0.1em] text-rose-200">Provider attempts</p>
              {lastAttempts.map((attempt) => (
                <p key={`${attempt.provider}-${attempt.error ?? "ok"}`}>
                  {attempt.provider}: {attempt.error ?? "ok"}
                </p>
              ))}
            </div>
          ) : null}
        </div>

        <div className="rounded border border-white/10 bg-white/[0.02] p-3">
          <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">Session Stats</p>
          <div className="mt-2 grid grid-cols-2 gap-2 text-zinc-300">
            <div className="rounded border border-white/10 bg-black/40 p-2">
              <p className="text-zinc-500">Last Provider</p>
              <p className="mt-1 break-all text-sm text-zinc-100">{lastProvider}</p>
            </div>
            <div className="rounded border border-white/10 bg-black/40 p-2">
              <p className="text-zinc-500">Last Model</p>
              <p className="mt-1 break-all text-sm text-zinc-100">{lastModel}</p>
            </div>
          </div>

          <div className="mt-3 rounded border border-white/10 bg-black/40 p-2">
            <p className="text-zinc-500">Usage Snapshot</p>
            {usageSummary ? (
              <div className="mt-1 grid grid-cols-2 gap-1 text-sm">
                <span>Requests: {usageSummary.totals.requests}</span>
                <span>Success: {usageSummary.totals.success}</span>
                <span>Failed: {usageSummary.totals.failed}</span>
                <span>Tokens: {usageSummary.totals.tokensTotal}</span>
              </div>
            ) : (
              <p className="mt-1 text-zinc-400">Load usage to view totals from audit logs.</p>
            )}
          </div>

          <div className="mt-3 rounded border border-white/10 bg-black/40 p-2">
            <p className="text-zinc-500">Provider Status</p>
            {providerStatus.length ? (
              <div className="mt-1 space-y-1 text-sm">
                {providerStatus.map((item) => (
                  <p key={item.name} className={item.configured ? "text-emerald-300" : "text-amber-300"}>
                    {item.name}: {item.configured ? "configured" : "missing key"}
                  </p>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-zinc-400">Load providers to check which AI keys are active.</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 rounded border border-white/10 bg-white/[0.02] p-3">
        <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">AI Response</p>
        <div className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded border border-white/10 bg-black/40 p-2 text-sm text-zinc-200">
          {responseText || "No response yet."}
        </div>
      </div>

      <div className={cn("mt-3 rounded border p-3", suggestedCode ? "border-emerald-300/30 bg-emerald-500/5" : "border-white/10 bg-white/[0.02]") }>
        <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">Suggested Code</p>
        {suggestedCode ? (
          <>
            <div className="mt-2 max-h-48 overflow-y-auto whitespace-pre rounded border border-white/10 bg-black/40 p-2 font-mono text-[12px] text-zinc-200">
              {suggestedCode}
            </div>
            <div className="mt-3 flex gap-2">
              <Button
                size="sm"
                onClick={() => onApplySuggestion(suggestedCode, task)}
                disabled={!activeFile}
              >
                Apply Suggestion To Active File
              </Button>
              <p className="self-center text-zinc-500">This marks the file dirty. Save manually after review.</p>
            </div>
          </>
        ) : (
          <p className="mt-1 text-zinc-400">No fenced code block detected in AI response yet.</p>
        )}
      </div>

      <div className="mt-3 rounded border border-white/10 bg-white/[0.02] p-3">
        <p className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">Recent AI History</p>
        {auditEvents.length ? (
          <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
            {auditEvents.map((event, index) => (
              <div key={`${event.timestamp}-${event.task}-${index}`} className="rounded border border-white/10 bg-black/40 p-2">
                <p className="text-[11px] text-zinc-400">
                  {new Date(event.timestamp).toLocaleTimeString()} · {event.task} · {event.success ? "ok" : "failed"}
                </p>
                <p className="text-[11px] text-zinc-500">
                  {event.provider ?? "n/a"} / {event.model ?? "n/a"} · {event.durationMs}ms
                </p>
                {event.error ? <p className="mt-1 text-[11px] text-rose-300">{event.error}</p> : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-zinc-400">Load history to view recent AI requests.</p>
        )}
      </div>
    </div>
  );
}
