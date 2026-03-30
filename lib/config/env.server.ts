import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

type ParsedEnvMap = Record<string, string>;

let cachedParsedEnv: ParsedEnvMap | null = null;

function parseEnvFile(content: string): ParsedEnvMap {
  const map: ParsedEnvMap = {};
  const lines = content.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const index = line.indexOf("=");
    if (index <= 0) {
      continue;
    }

    const key = line.slice(0, index).trim();
    if (!key) {
      continue;
    }

    const value = line.slice(index + 1).trim();
    map[key] = value.replace(/^['"]|['"]$/g, "");
  }

  return map;
}

function readEnvExample(): ParsedEnvMap {
  if (cachedParsedEnv) {
    return cachedParsedEnv;
  }

  const path = join(process.cwd(), ".env.example");
  if (!existsSync(path)) {
    cachedParsedEnv = {};
    return cachedParsedEnv;
  }

  try {
    const file = readFileSync(path, "utf8");
    cachedParsedEnv = parseEnvFile(file);
    return cachedParsedEnv;
  } catch {
    cachedParsedEnv = {};
    return cachedParsedEnv;
  }
}

export function getServerEnv(key: string): string | undefined {
  const direct = process.env[key]?.trim();
  if (direct) {
    return direct;
  }

  // Development fallback so local runs can use values from .env.example.
  if (process.env.NODE_ENV === "production") {
    return undefined;
  }

  const fallback = readEnvExample()[key]?.trim();
  return fallback || undefined;
}
