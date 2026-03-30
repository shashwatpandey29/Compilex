import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { spawn } from "node:child_process";
import ts from "typescript";

import { NextResponse } from "next/server";

import { safeRemoveDirectory } from "@/lib/runtime/cleanup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AnalyzeRequest = {
  language: string;
  code: string;
  filename?: string;
};

type Diagnostic = {
  source:
    | "typescript"
    | "python"
    | "go"
    | "rust"
    | "java"
    | "cpp"
    | "c"
    | "system";
  severity: "error" | "warning" | "info";
  message: string;
  line?: number;
  column?: number;
};

const MAX_CODE_LENGTH = 120_000;
const PY_TIMEOUT_MS = 8_000;

function normalizeLanguage(language: string): "typescript" | "javascript" | "python" | "other" {
  if (language === "go") {
    return "go" as "other";
  }

  if (language === "rust") {
    return "rust" as "other";
  }

  if (language === "java") {
    return "java" as "other";
  }

  if (language === "cpp") {
    return "cpp" as "other";
  }

  if (language === "c") {
    return "c" as "other";
  }

  if (language === "typescript") {
    return "typescript";
  }

  if (language === "javascript") {
    return "javascript";
  }

  if (language === "python") {
    return "python";
  }

  return "other";
}

function isEnoent(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "ENOENT"
  );
}

function runCompiler(
  entries: Array<{ command: string; args: string[] }>,
  cwd: string,
  timeoutMs: number
): Promise<{ stderr: string; notFound: boolean }> {
  return new Promise((resolve, reject) => {
    let index = 0;

    const attempt = () => {
      const entry = entries[index];
      if (!entry) {
        resolve({ stderr: "", notFound: true });
        return;
      }

      const child = spawn(entry.command, entry.args, {
        cwd,
        shell: false,
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });

      let stderr = "";
      const timeout = setTimeout(() => {
        stderr += `\nAnalysis timed out after ${timeoutMs}ms.`;
        child.kill("SIGTERM");
      }, timeoutMs);

      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
      });

      child.on("error", (error) => {
        clearTimeout(timeout);
        if (isEnoent(error)) {
          index += 1;
          attempt();
          return;
        }
        reject(error);
      });

      child.on("close", () => {
        clearTimeout(timeout);
        resolve({ stderr, notFound: false });
      });
    };

    attempt();
  });
}

function parseTypeScript(code: string, filename = "snippet.ts", mode: "typescript" | "javascript" = "typescript"): Diagnostic[] {
  const isTs = mode === "typescript";

  const result = ts.transpileModule(code, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2020,
      allowJs: !isTs,
      checkJs: !isTs,
      strict: false,
      noEmitOnError: false,
    },
    reportDiagnostics: true,
  });

  const diagnostics = result.diagnostics ?? [];
  if (!diagnostics.length) {
    return [];
  }

  return diagnostics.map((item) => {
    const flattened = ts.flattenDiagnosticMessageText(item.messageText, "\n");

    if (!item.file || item.start === undefined) {
      return {
        source: "typescript",
        severity: "error",
        message: flattened,
      } satisfies Diagnostic;
    }

    const position = item.file.getLineAndCharacterOfPosition(item.start);

    return {
      source: "typescript",
      severity:
        item.category === ts.DiagnosticCategory.Error
          ? "error"
          : item.category === ts.DiagnosticCategory.Warning
            ? "warning"
            : "info",
      message: flattened,
      line: position.line + 1,
      column: position.character + 1,
    } satisfies Diagnostic;
  });
}

function runPyCompile(filePath: string, cwd: string): Promise<{ stderr: string }> {
  return new Promise((resolve, reject) => {
    const commands: Array<{ command: string; args: string[] }> = [
      { command: "python", args: ["-m", "py_compile", filePath] },
      { command: "py", args: ["-3", "-m", "py_compile", filePath] },
    ];

    let cursor = 0;

    const attempt = () => {
      const item = commands[cursor];
      if (!item) {
        resolve({ stderr: "Python runtime not found in PATH." });
        return;
      }

      const child = spawn(item.command, item.args, {
        cwd,
        shell: false,
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });

      let stderr = "";
      const timeout = setTimeout(() => {
        stderr += `\nPython analysis timed out after ${PY_TIMEOUT_MS}ms.`;
        child.kill("SIGTERM");
      }, PY_TIMEOUT_MS);

      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
      });

      child.on("error", (error) => {
        clearTimeout(timeout);
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          (error as { code?: string }).code === "ENOENT"
        ) {
          cursor += 1;
          attempt();
          return;
        }

        reject(error);
      });

      child.on("close", () => {
        clearTimeout(timeout);
        resolve({ stderr });
      });
    };

    attempt();
  });
}

function parsePythonDiagnostics(stderr: string): Diagnostic[] {
  if (!stderr.trim()) {
    return [];
  }

  const lines = stderr.split(/\r?\n/).filter(Boolean);
  const result: Diagnostic[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";

    const fileMatch = line.match(/File\s+".*",\s+line\s+(\d+)/);
    if (fileMatch) {
      const row = Number(fileMatch[1]);
      const next = lines[i + 2] ?? lines[i + 1] ?? "Python syntax error";
      result.push({
        source: "python",
        severity: "error",
        message: next,
        line: Number.isFinite(row) ? row : undefined,
        column: 1,
      });
      continue;
    }

    result.push({
      source: "python",
      severity: "error",
      message: line,
    });
  }

  return result;
}

function parseCompilerDiagnostics(stderr: string, source: Diagnostic["source"]): Diagnostic[] {
  if (!stderr.trim()) {
    return [];
  }

  const lines = stderr.split(/\r?\n/).filter(Boolean);
  const diagnostics: Diagnostic[] = [];

  for (const line of lines) {
    const match = line.match(/:(\d+):(\d+):\s*(fatal\s+)?(error|warning|note):\s*(.+)$/i);

    if (match) {
      diagnostics.push({
        source,
        severity:
          match[4]?.toLowerCase() === "warning"
            ? "warning"
            : match[4]?.toLowerCase() === "note"
              ? "info"
              : "error",
        message: match[5] ?? line,
        line: Number(match[1]),
        column: Number(match[2]),
      });
      continue;
    }

    diagnostics.push({
      source,
      severity: /warning/i.test(line) ? "warning" : "error",
      message: line,
    });
  }

  return diagnostics;
}

async function analyzePython(code: string): Promise<Diagnostic[]> {
  const workDir = await mkdtemp(join(tmpdir(), "compilex-analyze-py-"));
  const path = join(workDir, `${randomUUID()}.py`);

  try {
    await writeFile(path, code, "utf8");
    const processResult = await runPyCompile(path, workDir);
    return parsePythonDiagnostics(processResult.stderr);
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function analyzeGo(code: string): Promise<Diagnostic[]> {
  const workDir = await mkdtemp(join(tmpdir(), "compilex-analyze-go-"));
  const filePath = join(workDir, `${randomUUID()}.go`);

  try {
    await writeFile(filePath, code, "utf8");
    const result = await runCompiler(
      [{ command: "go", args: ["build", filePath] }],
      workDir,
      PY_TIMEOUT_MS
    );

    if (result.notFound) {
      return [{ source: "go", severity: "info", message: "Go toolchain not found in PATH." }];
    }

    return parseCompilerDiagnostics(result.stderr, "go");
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function analyzeRust(code: string): Promise<Diagnostic[]> {
  const workDir = await mkdtemp(join(tmpdir(), "compilex-analyze-rs-"));
  const filePath = join(workDir, `${randomUUID()}.rs`);

  try {
    await writeFile(filePath, code, "utf8");
    const result = await runCompiler(
      [{ command: "rustc", args: [filePath, "--emit", "metadata", "-o", "out.rmeta"] }],
      workDir,
      PY_TIMEOUT_MS
    );

    if (result.notFound) {
      return [{ source: "rust", severity: "info", message: "Rust toolchain not found in PATH." }];
    }

    return parseCompilerDiagnostics(result.stderr, "rust");
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function analyzeJava(code: string, filename?: string): Promise<Diagnostic[]> {
  const workDir = await mkdtemp(join(tmpdir(), "compilex-analyze-java-"));
  const safeName = filename?.trim() ? basename(filename) : "Main.java";
  const sourceName = extname(safeName) === ".java" ? safeName : `${safeName}.java`;
  const sourcePath = join(workDir, sourceName);

  try {
    await writeFile(sourcePath, code, "utf8");
    const result = await runCompiler(
      [{ command: "javac", args: [sourcePath] }],
      workDir,
      PY_TIMEOUT_MS
    );

    if (result.notFound) {
      return [{ source: "java", severity: "info", message: "JDK not found in PATH." }];
    }

    return parseCompilerDiagnostics(result.stderr, "java");
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function analyzeCpp(code: string): Promise<Diagnostic[]> {
  const workDir = await mkdtemp(join(tmpdir(), "compilex-analyze-cpp-"));
  const sourcePath = join(workDir, `${randomUUID()}.cpp`);

  try {
    await writeFile(sourcePath, code, "utf8");
    const result = await runCompiler(
      [
        { command: "g++", args: ["-std=c++17", "-fsyntax-only", sourcePath] },
        { command: "clang++", args: ["-std=c++17", "-fsyntax-only", sourcePath] },
      ],
      workDir,
      PY_TIMEOUT_MS
    );

    if (result.notFound) {
      return [{ source: "cpp", severity: "info", message: "C++ compiler not found in PATH." }];
    }

    return parseCompilerDiagnostics(result.stderr, "cpp");
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function analyzeC(code: string): Promise<Diagnostic[]> {
  const workDir = await mkdtemp(join(tmpdir(), "compilex-analyze-c-"));
  const sourcePath = join(workDir, `${randomUUID()}.c`);

  try {
    await writeFile(sourcePath, code, "utf8");
    const result = await runCompiler(
      [
        { command: "gcc", args: ["-fsyntax-only", sourcePath] },
        { command: "clang", args: ["-fsyntax-only", sourcePath] },
      ],
      workDir,
      PY_TIMEOUT_MS
    );

    if (result.notFound) {
      return [{ source: "c", severity: "info", message: "C compiler not found in PATH." }];
    }

    return parseCompilerDiagnostics(result.stderr, "c");
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

export async function POST(request: Request) {
  let body: AnalyzeRequest;

  try {
    body = (await request.json()) as AnalyzeRequest;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid JSON body.",
      },
      { status: 400 }
    );
  }

  if (typeof body.code !== "string" || typeof body.language !== "string") {
    return NextResponse.json(
      {
        ok: false,
        error: "Expected 'language' and 'code' string fields.",
      },
      { status: 400 }
    );
  }

  if (body.code.length > MAX_CODE_LENGTH) {
    return NextResponse.json(
      {
        ok: false,
        error: `Code exceeds ${MAX_CODE_LENGTH} characters.`,
      },
      { status: 413 }
    );
  }

  const normalized = normalizeLanguage(body.language);

  try {
    let diagnostics: Diagnostic[] = [];

    if (normalized === "typescript") {
      diagnostics = parseTypeScript(body.code, body.filename ?? "snippet.ts", "typescript");
    } else if (normalized === "javascript") {
      diagnostics = parseTypeScript(body.code, body.filename ?? "snippet.js", "javascript");
    } else if (normalized === "python") {
      diagnostics = await analyzePython(body.code);
    } else if (normalized === "other" && body.language === "go") {
      diagnostics = await analyzeGo(body.code);
    } else if (normalized === "other" && body.language === "rust") {
      diagnostics = await analyzeRust(body.code);
    } else if (normalized === "other" && body.language === "java") {
      diagnostics = await analyzeJava(body.code, body.filename);
    } else if (normalized === "other" && body.language === "cpp") {
      diagnostics = await analyzeCpp(body.code);
    } else if (normalized === "other" && body.language === "c") {
      diagnostics = await analyzeC(body.code);
    } else {
      diagnostics = [
        {
          source: "system",
          severity: "info",
          message: "Diagnostics currently support TypeScript, JavaScript, Python, Go, Rust, Java, C++, and C.",
        },
      ];
    }

    return NextResponse.json({
      ok: true,
      diagnostics,
    });
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: string }).message)
        : "Unknown analysis failure.";

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
