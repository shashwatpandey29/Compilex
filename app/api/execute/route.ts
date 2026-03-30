import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { platform, tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { spawn } from "node:child_process";
import ts from "typescript";

import { NextResponse } from "next/server";

import { safeRemoveDirectory } from "@/lib/runtime/cleanup";

export const runtime = "nodejs";

type SupportedRuntime =
  | "typescript"
  | "javascript"
  | "python"
  | "go"
  | "rust"
  | "java"
  | "cpp"
  | "c";

type ExecuteRequestBody = {
  language: string;
  code: string;
  filename?: string;
};

type ExecuteResult = {
  ok: boolean;
  runtime: SupportedRuntime;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
};

const MAX_CODE_LENGTH = 100_000;
const MAX_OUTPUT_LENGTH = 16_000;
const TIMEOUT_MS = 8_000;

function clampOutput(value: string): string {
  if (value.length <= MAX_OUTPUT_LENGTH) {
    return value;
  }

  return `${value.slice(0, MAX_OUTPUT_LENGTH)}\n[truncated] Output exceeded ${MAX_OUTPUT_LENGTH} chars.`;
}

function normalizeRuntime(language: string): SupportedRuntime | null {
  const supported: SupportedRuntime[] = [
    "typescript",
    "javascript",
    "python",
    "go",
    "rust",
    "java",
    "cpp",
    "c",
  ];

  if (supported.includes(language as SupportedRuntime)) {
    return language as SupportedRuntime;
  }

  return null;
}

function isEnoent(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "ENOENT"
  );
}

function runtimeNotFound(message: string): {
  stdout: string;
  stderr: string;
  exitCode: number;
} {
  return {
    stdout: "",
    stderr: message,
    exitCode: 127,
  };
}

async function runWithFallback(
  entries: Array<{ command: string; args: string[] }>,
  cwd: string,
  notFoundMessage: string
): Promise<{ stdout: string; stderr: string; exitCode: number | null }> {
  let lastError: unknown = null;

  for (const entry of entries) {
    try {
      return await runProcess(entry.command, entry.args, cwd);
    } catch (error) {
      if (isEnoent(error)) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }

  const details =
    typeof lastError === "object" && lastError !== null && "message" in lastError
      ? `\n${String((lastError as { message?: string }).message)}`
      : "";

  return runtimeNotFound(`${notFoundMessage}${details}`);
}

async function runProcess(command: string, args: string[], cwd: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      shell: false,
      env: {
        ...process.env,
        PATH: process.env.PATH ?? "",
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";

    const timeout = setTimeout(() => {
      stderr += `\nExecution timed out after ${TIMEOUT_MS}ms.`;
      child.kill("SIGTERM");
      setTimeout(() => {
        child.kill("SIGKILL");
      }, 250);
    }, TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });

    child.on("close", (code) => {
      clearTimeout(timeout);
      resolve({
        stdout: clampOutput(stdout),
        stderr: clampOutput(stderr),
        exitCode: code,
      });
    });
  });
}

function formatTypeScriptDiagnostics(
  diagnostics: readonly ts.Diagnostic[]
): string {
  if (!diagnostics.length) {
    return "";
  }

  return diagnostics
    .map((diagnostic) => {
      const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
      if (!diagnostic.file || diagnostic.start === undefined) {
        return message;
      }

      const position = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
      return `${diagnostic.file.fileName}:${position.line + 1}:${position.character + 1} ${message}`;
    })
    .join("\n");
}

async function executeTypeScript(code: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
}> {
  const transpiled = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      strict: false,
      esModuleInterop: true,
    },
    reportDiagnostics: true,
    fileName: "snippet.ts",
  });

  const diagnostics = formatTypeScriptDiagnostics(transpiled.diagnostics ?? []);
  if (diagnostics) {
    return {
      stdout: "",
      stderr: diagnostics,
      exitCode: 1,
    };
  }

  const workDir = await mkdtemp(join(tmpdir(), "versatile-ide-ts-"));
  const filePath = join(workDir, `${randomUUID()}.js`);

  try {
    await writeFile(filePath, transpiled.outputText, "utf8");
    return await runProcess("node", [filePath], workDir);
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function executeJavaScript(code: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
}> {
  const workDir = await mkdtemp(join(tmpdir(), "versatile-ide-js-"));
  const filePath = join(workDir, `${randomUUID()}.js`);

  try {
    await writeFile(filePath, code, "utf8");
    return await runProcess("node", [filePath], workDir);
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function executePython(code: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
}> {
  const workDir = await mkdtemp(join(tmpdir(), "versatile-ide-py-"));
  const filePath = join(workDir, `${randomUUID()}.py`);

  try {
    await writeFile(filePath, code, "utf8");

    return runWithFallback(
      [
        { command: "python", args: [filePath] },
        { command: "py", args: ["-3", filePath] },
      ],
      workDir,
      "Python runtime not found. Install Python 3 and ensure it is in PATH."
    );
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function executeGo(code: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
}> {
  const workDir = await mkdtemp(join(tmpdir(), "versatile-ide-go-"));
  const filePath = join(workDir, "main.go");

  try {
    await writeFile(filePath, code, "utf8");

    return runWithFallback(
      [{ command: "go", args: ["run", filePath] }],
      workDir,
      "Go runtime not found. Install Go and ensure 'go' is in PATH."
    );
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function executeRust(code: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
}> {
  const workDir = await mkdtemp(join(tmpdir(), "versatile-ide-rs-"));
  const sourcePath = join(workDir, "main.rs");
  const outputPath = join(
    workDir,
    platform() === "win32" ? "main.exe" : "main"
  );

  try {
    await writeFile(sourcePath, code, "utf8");

    const compileResult = await runWithFallback(
      [{ command: "rustc", args: [sourcePath, "-O", "-o", outputPath] }],
      workDir,
      "Rust compiler not found. Install Rust toolchain and ensure 'rustc' is in PATH."
    );

    if (compileResult.exitCode !== 0) {
      return compileResult;
    }

    return runProcess(outputPath, [], workDir);
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function executeJava(code: string, filename?: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
}> {
  const workDir = await mkdtemp(join(tmpdir(), "versatile-ide-java-"));
  const safeFilename = filename?.trim() ? basename(filename) : "Main.java";
  const sourceFilename = extname(safeFilename) === ".java" ? safeFilename : `${safeFilename}.java`;
  const sourcePath = join(workDir, sourceFilename);
  const className = basename(sourceFilename, ".java");

  try {
    await writeFile(sourcePath, code, "utf8");

    const compileResult = await runWithFallback(
      [{ command: "javac", args: [sourcePath] }],
      workDir,
      "Java compiler not found. Install JDK and ensure 'javac' is in PATH."
    );

    if (compileResult.exitCode !== 0) {
      return compileResult;
    }

    return runWithFallback(
      [{ command: "java", args: ["-cp", workDir, className] }],
      workDir,
      "Java runtime not found. Install Java and ensure 'java' is in PATH."
    );
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function executeCpp(code: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
}> {
  const workDir = await mkdtemp(join(tmpdir(), "versatile-ide-cpp-"));
  const sourcePath = join(workDir, "main.cpp");
  const outputPath = join(
    workDir,
    platform() === "win32" ? "main.exe" : "main"
  );

  try {
    await writeFile(sourcePath, code, "utf8");

    const compileResult = await runWithFallback(
      [
        { command: "g++", args: [sourcePath, "-std=c++17", "-O2", "-o", outputPath] },
        { command: "clang++", args: [sourcePath, "-std=c++17", "-O2", "-o", outputPath] },
      ],
      workDir,
      "C++ compiler not found. Install g++/clang++ and ensure it is in PATH."
    );

    if (compileResult.exitCode !== 0) {
      return compileResult;
    }

    return runProcess(outputPath, [], workDir);
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

async function executeC(code: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
}> {
  const workDir = await mkdtemp(join(tmpdir(), "versatile-ide-c-"));
  const sourcePath = join(workDir, "main.c");
  const outputPath = join(
    workDir,
    platform() === "win32" ? "main.exe" : "main"
  );

  try {
    await writeFile(sourcePath, code, "utf8");

    const compileResult = await runWithFallback(
      [
        { command: "gcc", args: [sourcePath, "-O2", "-o", outputPath] },
        { command: "clang", args: [sourcePath, "-O2", "-o", outputPath] },
      ],
      workDir,
      "C compiler not found. Install gcc/clang and ensure it is in PATH."
    );

    if (compileResult.exitCode !== 0) {
      return compileResult;
    }

    return runProcess(outputPath, [], workDir);
  } finally {
    await safeRemoveDirectory(workDir);
  }
}

export async function POST(request: Request) {
  const start = Date.now();

  let body: ExecuteRequestBody;

  try {
    body = (await request.json()) as ExecuteRequestBody;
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
        error: "Request must include string fields: language and code.",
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

  const runtime = normalizeRuntime(body.language);
  if (!runtime) {
    return NextResponse.json(
      {
        ok: false,
        error: `Runtime '${body.language}' is not enabled yet.`,
      },
      { status: 400 }
    );
  }

  try {
    let processResult: {
      stdout: string;
      stderr: string;
      exitCode: number | null;
    };

    if (runtime === "typescript") {
      processResult = await executeTypeScript(body.code);
    } else if (runtime === "javascript") {
      processResult = await executeJavaScript(body.code);
    } else if (runtime === "python") {
      processResult = await executePython(body.code);
    } else if (runtime === "go") {
      processResult = await executeGo(body.code);
    } else if (runtime === "rust") {
      processResult = await executeRust(body.code);
    } else if (runtime === "java") {
      processResult = await executeJava(body.code, body.filename);
    } else if (runtime === "cpp") {
      processResult = await executeCpp(body.code);
    } else {
      processResult = await executeC(body.code);
    }

    const response: ExecuteResult = {
      ok: processResult.exitCode === 0,
      runtime,
      stdout: processResult.stdout,
      stderr: processResult.stderr,
      exitCode: processResult.exitCode,
      durationMs: Date.now() - start,
    };

    return NextResponse.json(response, {
      status: processResult.exitCode === 0 ? 200 : 400,
    });
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: string }).message)
        : "Unknown execution failure.";

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
