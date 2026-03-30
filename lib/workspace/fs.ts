import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize, relative, sep } from "node:path";

export type WorkspaceNode = {
  name: string;
  path: string;
  type: "file" | "folder";
  children?: WorkspaceNode[];
};

const WORKSPACE_DIR = join(process.cwd(), ".compilex-workspace");

const SEED_FILES: Array<{ path: string; content: string }> = [
  {
    path: "main.ts",
    content: `export function hello(name: string): string {\n  return \`Hello, \${name}!\`;\n}\n\nconsole.log(hello(\"CompileX\"));\n`,
  },
  {
    path: "app.py",
    content: `def hello(name: str) -> str:\n    return f\"Hello, {name}!\"\n\nprint(hello(\"CompileX\"))\n`,
  },
  {
    path: "README.md",
    content: `# CompileX Workspace\n\nThis folder is the persistent IDE workspace for Phase 4.\n`,
  },
];

function normalizeRelativePath(input: string): string {
  const cleaned = input.replace(/\\/g, "/").trim();
  return cleaned.replace(/^\/+/, "");
}

function resolveWorkspacePath(relativePath: string): string {
  const normalizedRelative = normalizeRelativePath(relativePath);
  const resolved = normalize(join(WORKSPACE_DIR, normalizedRelative));
  const relativeFromRoot = relative(WORKSPACE_DIR, resolved);

  if (
    relativeFromRoot.startsWith("..") ||
    relativeFromRoot.includes(`..${sep}`) ||
    normalizeRelativePath(relativeFromRoot).startsWith("..")
  ) {
    throw new Error("Invalid workspace path.");
  }

  return resolved;
}

async function ensureSeedFile(pathFromRoot: string, content: string) {
  const full = resolveWorkspacePath(pathFromRoot);

  try {
    await stat(full);
  } catch {
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content, "utf8");
  }
}

export async function ensureWorkspaceReady() {
  await mkdir(WORKSPACE_DIR, { recursive: true });

  for (const item of SEED_FILES) {
    await ensureSeedFile(item.path, item.content);
  }
}

async function walkDirectory(dirPath: string, relPath = ""): Promise<WorkspaceNode[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  const nodes: WorkspaceNode[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }

    const nodeRelPath = relPath ? `${relPath}/${entry.name}` : entry.name;
    const fullPath = join(dirPath, entry.name);

    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        path: nodeRelPath,
        type: "folder",
        children: await walkDirectory(fullPath, nodeRelPath),
      });
      continue;
    }

    nodes.push({
      name: entry.name,
      path: nodeRelPath,
      type: "file",
    });
  }

  nodes.sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === "folder" ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  return nodes;
}

export async function listWorkspaceTree(): Promise<WorkspaceNode[]> {
  await ensureWorkspaceReady();
  return walkDirectory(WORKSPACE_DIR);
}

export async function readWorkspaceFile(pathFromRoot: string): Promise<string> {
  await ensureWorkspaceReady();
  const full = resolveWorkspacePath(pathFromRoot);
  return readFile(full, "utf8");
}

export async function createWorkspaceFile(pathFromRoot: string, content: string) {
  await ensureWorkspaceReady();
  const full = resolveWorkspacePath(pathFromRoot);

  await mkdir(dirname(full), { recursive: true });

  try {
    await stat(full);
    throw new Error("File already exists.");
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "message" in error &&
      (error as { message?: string }).message === "File already exists."
    ) {
      throw error;
    }
  }

  await writeFile(full, content, "utf8");
}

export async function writeWorkspaceFile(pathFromRoot: string, content: string) {
  await ensureWorkspaceReady();
  const full = resolveWorkspacePath(pathFromRoot);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, content, "utf8");
}

export async function createWorkspaceFolder(pathFromRoot: string) {
  await ensureWorkspaceReady();
  const full = resolveWorkspacePath(pathFromRoot);
  await mkdir(full, { recursive: true });
}

export async function deleteWorkspacePath(pathFromRoot: string) {
  await ensureWorkspaceReady();
  const full = resolveWorkspacePath(pathFromRoot);
  await rm(full, { recursive: true, force: true });
}

export function inferLanguageFromPath(pathFromRoot: string): string {
  const ext = extname(pathFromRoot).toLowerCase();

  switch (ext) {
    case ".ts":
    case ".tsx":
      return "typescript";
    case ".js":
    case ".jsx":
      return "javascript";
    case ".py":
      return "python";
    case ".go":
      return "go";
    case ".rs":
      return "rust";
    case ".java":
      return "java";
    case ".cpp":
    case ".cc":
    case ".cxx":
      return "cpp";
    case ".c":
      return "c";
    case ".json":
      return "json";
    case ".md":
      return "markdown";
    default:
      return "plaintext";
  }
}
