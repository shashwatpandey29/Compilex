import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { getMongoDb, isMongoEnabled } from "@/lib/db/mongodb";

export type AiAuditEvent = {
  timestamp: string;
  route: string;
  task: string;
  clientId: string;
  language?: string;
  preferredProvider?: string;
  provider?: string;
  model?: string;
  success: boolean;
  durationMs: number;
  error?: string;
  secretsRedacted?: boolean;
  usage?: {
    input: number;
    output: number;
    total: number;
  };
};

export type AiUsageSummary = {
  totals: {
    requests: number;
    success: number;
    failed: number;
    tokensIn: number;
    tokensOut: number;
    tokensTotal: number;
  };
  byProvider: Array<{
    provider: string;
    requests: number;
    success: number;
    failed: number;
    tokensTotal: number;
  }>;
  byTask: Array<{
    task: string;
    requests: number;
    success: number;
    failed: number;
  }>;
};

const SYSTEM_DIR = join(process.cwd(), ".compilex-workspace", ".system");
const AUDIT_FILE = join(SYSTEM_DIR, "ai-audit.jsonl");

async function ensureAuditStorage(): Promise<void> {
  await mkdir(SYSTEM_DIR, { recursive: true });
}

async function getMongoCollection() {
  if (!isMongoEnabled()) {
    return null;
  }

  const db = await getMongoDb();
  if (!db) {
    return null;
  }

  return db.collection<AiAuditEvent>("ai_audit_events");
}

export async function appendAiAuditEvent(event: AiAuditEvent): Promise<void> {
  try {
    const collection = await getMongoCollection();
    if (collection) {
      await collection.insertOne(event);
      return;
    }
  } catch {
    // Fallback to local JSONL storage if Mongo is unavailable.
  }

  await ensureAuditStorage();
  await appendFile(AUDIT_FILE, `${JSON.stringify(event)}\n`, "utf8");
}

function parseAuditLine(line: string): AiAuditEvent | null {
  if (!line.trim()) {
    return null;
  }

  try {
    const raw = JSON.parse(line) as Partial<AiAuditEvent>;
    if (
      typeof raw.timestamp !== "string" ||
      typeof raw.route !== "string" ||
      typeof raw.task !== "string" ||
      typeof raw.clientId !== "string" ||
      typeof raw.success !== "boolean" ||
      typeof raw.durationMs !== "number"
    ) {
      return null;
    }

    return raw as AiAuditEvent;
  } catch {
    return null;
  }
}

export async function readAiAuditEvents(limit = 100): Promise<AiAuditEvent[]> {
  try {
    const collection = await getMongoCollection();
    if (collection) {
      const events = await collection
        .find({})
        .sort({ timestamp: -1 })
        .limit(Math.max(1, Math.min(limit, 1000)))
        .toArray();

      return events.map((item) => ({ ...item }));
    }
  } catch {
    // Fallback to local JSONL storage if Mongo is unavailable.
  }

  try {
    const content = await readFile(AUDIT_FILE, "utf8");
    const lines = content.split(/\r?\n/);
    const events = lines.map(parseAuditLine).filter((item): item is AiAuditEvent => item !== null);
    return events.slice(-Math.max(1, Math.min(limit, 1000))).reverse();
  } catch (error) {
    const isMissing =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "ENOENT";

    if (isMissing) {
      return [];
    }

    throw error;
  }
}

export function summarizeAiUsage(events: AiAuditEvent[]): AiUsageSummary {
  const providerMap = new Map<string, { requests: number; success: number; failed: number; tokensTotal: number }>();
  const taskMap = new Map<string, { requests: number; success: number; failed: number }>();

  const totals = {
    requests: 0,
    success: 0,
    failed: 0,
    tokensIn: 0,
    tokensOut: 0,
    tokensTotal: 0,
  };

  for (const event of events) {
    totals.requests += 1;
    totals.success += event.success ? 1 : 0;
    totals.failed += event.success ? 0 : 1;
    totals.tokensIn += event.usage?.input ?? 0;
    totals.tokensOut += event.usage?.output ?? 0;
    totals.tokensTotal += event.usage?.total ?? 0;

    const provider = event.provider ?? "unknown";
    const providerItem = providerMap.get(provider) ?? {
      requests: 0,
      success: 0,
      failed: 0,
      tokensTotal: 0,
    };

    providerItem.requests += 1;
    providerItem.success += event.success ? 1 : 0;
    providerItem.failed += event.success ? 0 : 1;
    providerItem.tokensTotal += event.usage?.total ?? 0;
    providerMap.set(provider, providerItem);

    const taskItem = taskMap.get(event.task) ?? {
      requests: 0,
      success: 0,
      failed: 0,
    };

    taskItem.requests += 1;
    taskItem.success += event.success ? 1 : 0;
    taskItem.failed += event.success ? 0 : 1;
    taskMap.set(event.task, taskItem);
  }

  return {
    totals,
    byProvider: Array.from(providerMap.entries()).map(([provider, values]) => ({
      provider,
      ...values,
    })),
    byTask: Array.from(taskMap.entries()).map(([task, values]) => ({
      task,
      ...values,
    })),
  };
}
