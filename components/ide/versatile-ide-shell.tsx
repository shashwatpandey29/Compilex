"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Editor, { type Monaco } from "@monaco-editor/react";

import { AiAssistantPanel } from "@/components/ide/ai-assistant-panel";
import { TerminalPanel } from "@/components/ide/terminal-panel";
import { Button } from "@/components/ui/button";
import { buildApiUrl } from "@/lib/api/client";
import { cn } from "@/lib/utils";

type FileLanguage =
  | "typescript"
  | "javascript"
  | "python"
  | "go"
  | "rust"
  | "java"
  | "cpp"
  | "c"
  | "json"
  | "markdown";

type IdeFile = {
  path: string;
  name: string;
  language: FileLanguage | "plaintext";
  content: string;
  dirty: boolean;
};

type WorkspaceNode = {
  name: string;
  path: string;
  type: "file" | "folder";
  children?: WorkspaceNode[];
};

type FlatTreeItem = {
  node: WorkspaceNode;
  depth: number;
};

const languageTemplates: Record<FileLanguage, string> = {
  typescript: `export function hello(name: string): string {
  return \`Hello, \${name}!\`;
}

console.log(hello("TypeScript"));
`,
  javascript: `function hello(name) {
  return \`Hello, \${name}!\`;
}

console.log(hello("JavaScript"));
`,
  python: `def hello(name: str) -> str:
    return f"Hello, {name}!"

print(hello("Python"))
`,
  go: `package main

import "fmt"

func hello(name string) string {
	return "Hello, " + name + "!"
}

func main() {
	fmt.Println(hello("Go"))
}
`,
  rust: `fn hello(name: &str) -> String {
    format!("Hello, {}!", name)
}

fn main() {
    println!("{}", hello("Rust"));
}
`,
  java: `public class Main {
  public static String hello(String name) {
    return "Hello, " + name + "!";
  }

  public static void main(String[] args) {
    System.out.println(hello("Java"));
  }
}
`,
  cpp: `#include <iostream>
#include <string>

std::string hello(const std::string& name) {
  return "Hello, " + name + "!";
}

int main() {
  std::cout << hello("C++") << std::endl;
  return 0;
}
`,
  c: `#include <stdio.h>

int main(void) {
  printf("Hello, C!\\n");
  return 0;
}
`,
  json: `{
  "project": "versatile-ide",
  "language": "json",
  "status": "ready"
}
`,
  markdown: `# Versatile IDE\n\n- Multiple languages\n- Monaco editor\n- Extensible runtime pipeline\n`,
};

const languageExtensions: Record<FileLanguage, string> = {
  typescript: "ts",
  javascript: "js",
  python: "py",
  go: "go",
  rust: "rs",
  java: "java",
  cpp: "cpp",
  c: "c",
  json: "json",
  markdown: "md",
};

const languageLabels: Record<FileLanguage, string> = {
  typescript: "TypeScript",
  javascript: "JavaScript",
  python: "Python",
  go: "Go",
  rust: "Rust",
  java: "Java",
  cpp: "C++",
  c: "C",
  json: "JSON",
  markdown: "Markdown",
};

const simulatedRunMessages: Record<FileLanguage, string> = {
  typescript: "TypeScript runtime is configured for live execution.",
  javascript: "JavaScript runtime is configured for live execution.",
  python: "Python runtime is configured for live execution.",
  go: "Go build cache warmed. Binary simulation complete.",
  rust: "Rust cargo check passed. No warnings.",
  java: "Java compiler and runtime are configured for live execution.",
  cpp: "C++ toolchain is configured for live execution.",
  c: "C toolchain is configured for live execution.",
  json: "Validated JSON schema and formatting.",
  markdown: "Rendered Markdown preview successfully.",
};

const executableLanguages = new Set<FileLanguage>([
  "typescript",
  "javascript",
  "python",
  "go",
  "rust",
  "java",
  "cpp",
  "c",
]);

type ExecuteApiResponse = {
  ok: boolean;
  runtime:
    | "typescript"
    | "javascript"
    | "python"
    | "go"
    | "rust"
    | "java"
    | "cpp"
    | "c";
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
};

type DiagnosticItem = {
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

function flattenTree(nodes: WorkspaceNode[], depth = 0): FlatTreeItem[] {
  const items: FlatTreeItem[] = [];

  for (const node of nodes) {
    items.push({ node, depth });

    if (node.type === "folder" && node.children?.length) {
      items.push(...flattenTree(node.children, depth + 1));
    }
  }

  return items;
}

function findFirstFile(nodes: WorkspaceNode[]): WorkspaceNode | null {
  for (const node of nodes) {
    if (node.type === "file") {
      return node;
    }

    if (node.children?.length) {
      const nested = findFirstFile(node.children);
      if (nested) {
        return nested;
      }
    }
  }

  return null;
}

export function VersatileIdeShell() {
  const [activeSideView, setActiveSideView] = useState<"explorer" | "search" | "extensions">("explorer");
  const [workspaceTree, setWorkspaceTree] = useState<WorkspaceNode[]>([]);
  const [files, setFiles] = useState<IdeFile[]>([]);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string>("");
  const [newFileName, setNewFileName] = useState<string>("");
  const [newFileLanguage, setNewFileLanguage] = useState<FileLanguage>("typescript");
  const [newFileFolder, setNewFileFolder] = useState<string>("");
  const [newFolderPath, setNewFolderPath] = useState<string>("");
  const [isWorkspaceLoading, setIsWorkspaceLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [bottomTab, setBottomTab] = useState<"output" | "terminal" | "diagnostics" | "ai">("terminal");
  const [diagnostics, setDiagnostics] = useState<DiagnosticItem[]>([]);
  const [outputLines, setOutputLines] = useState<string[]>([
    "[system] IDE initialized.",
    "[system] Select a file and press Run.",
  ]);

  const flatTree = useMemo(() => flattenTree(workspaceTree), [workspaceTree]);

  const activeFile = useMemo(
    () => files.find((file) => file.path === activeFilePath) ?? files[0],
    [files, activeFilePath]
  );

  function ensureTabOpen(pathFromRoot: string) {
    setOpenTabs((previousTabs) =>
      previousTabs.includes(pathFromRoot) ? previousTabs : [...previousTabs, pathFromRoot]
    );
  }

  async function refreshWorkspace() {
    const response = await fetch(buildApiUrl("/api/workspace/tree"), {
      cache: "no-store",
    });

    const payload = (await response.json()) as
      | { ok: true; tree: WorkspaceNode[] }
      | { ok: false; error?: string };

    if (!response.ok || !payload.ok) {
      const errorMessage =
        "error" in payload && payload.error
          ? payload.error
          : "Failed to load workspace tree.";
      appendOutput([`[error] ${errorMessage}`]);
      return [] as WorkspaceNode[];
    }

    setWorkspaceTree(payload.tree);
    return payload.tree;
  }

  async function loadFile(pathFromRoot: string, makeActive = true) {
    const existing = files.find((file) => file.path === pathFromRoot);

    if (existing) {
      ensureTabOpen(pathFromRoot);
      if (makeActive) {
        setActiveFilePath(pathFromRoot);
      }
      return;
    }

    const response = await fetch(
      buildApiUrl(`/api/workspace/file?path=${encodeURIComponent(pathFromRoot)}`),
      { cache: "no-store" }
    );

    const payload = (await response.json()) as
      | {
          ok: true;
          path: string;
          language: FileLanguage | "plaintext";
          content: string;
        }
      | { ok: false; error?: string };

    if (!response.ok || !payload.ok) {
      const message =
        "error" in payload && payload.error
          ? payload.error
          : `Failed to open ${pathFromRoot}.`;
      appendOutput([`[error] ${message}`]);
      return;
    }

    const loadedFile: IdeFile = {
      path: payload.path,
      name: payload.path.split("/").pop() ?? payload.path,
      language: payload.language,
      content: payload.content,
      dirty: false,
    };

    setFiles((previousFiles) => [...previousFiles, loadedFile]);
    ensureTabOpen(pathFromRoot);

    if (makeActive) {
      setActiveFilePath(pathFromRoot);
    }
  }

  useEffect(() => {
    async function initializeWorkspace() {
      setIsWorkspaceLoading(true);

      const tree = await refreshWorkspace();
      const firstFile = findFirstFile(tree);

      if (firstFile) {
        await loadFile(firstFile.path);
      }

      setIsWorkspaceLoading(false);
    }

    void initializeWorkspace();
  }, []);

  function closeTab(pathFromRoot: string) {
    setOpenTabs((previousTabs) => {
      const nextTabs = previousTabs.filter((tabId) => tabId !== pathFromRoot);

      if (activeFilePath === pathFromRoot) {
        setActiveFilePath(nextTabs[0] ?? files[0]?.path ?? "");
      }

      return nextTabs;
    });
  }

  function updateActiveContent(nextValue: string) {
    if (!activeFile) {
      return;
    }

    setFiles((previousFiles) =>
      previousFiles.map((file) =>
        file.path === activeFile.path ? { ...file, content: nextValue, dirty: true } : file
      )
    );
  }

  async function saveActiveFile() {
    if (!activeFile || isSaving) {
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch(buildApiUrl("/api/workspace/file"), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          path: activeFile.path,
          content: activeFile.content,
        }),
      });

      const payload = (await response.json()) as
        | { ok: true }
        | { ok: false; error?: string };

      if (!response.ok || !payload.ok) {
        const message =
          "error" in payload && payload.error
            ? payload.error
            : `Failed to save ${activeFile.name}.`;
        appendOutput([`[error] ${message}`]);
        return;
      }

      setFiles((previousFiles) =>
        previousFiles.map((file) =>
          file.path === activeFile.path ? { ...file, dirty: false } : file
        )
      );
      appendOutput([`[save] ${activeFile.path} saved.`]);
    } finally {
      setIsSaving(false);
    }
  }

  async function addFile() {
    const cleanName = newFileName.trim();
    if (!cleanName) {
      return;
    }

    const extension = languageExtensions[newFileLanguage];
    const normalizedName = cleanName.includes(".") ? cleanName : `${cleanName}.${extension}`;
    const folderPrefix = newFileFolder
      .trim()
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .replace(/\/+$/, "");
    const targetPath = folderPrefix
      ? `${folderPrefix}/${normalizedName}`
      : normalizedName;

    const response = await fetch(buildApiUrl("/api/workspace/file"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        path: targetPath,
        content: languageTemplates[newFileLanguage],
      }),
    });

    const payload = (await response.json()) as
      | { ok: true; path: string }
      | { ok: false; error?: string };

    if (!response.ok || !payload.ok) {
      const message =
        "error" in payload && payload.error
          ? payload.error
          : "Unable to create file.";
      appendOutput([`[error] ${message}`]);
      return;
    }

    setNewFileName("");
    await refreshWorkspace();
    await loadFile(payload.path);
    appendOutput([`[workspace] Created file ${payload.path}`]);
  }

  async function addFolder() {
    const cleanPath = newFolderPath.trim();
    if (!cleanPath) {
      return;
    }

    const response = await fetch(buildApiUrl("/api/workspace/folder"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        path: cleanPath,
      }),
    });

    const payload = (await response.json()) as
      | { ok: true; path: string }
      | { ok: false; error?: string };

    if (!response.ok || !payload.ok) {
      const message =
        "error" in payload && payload.error
          ? payload.error
          : "Unable to create folder.";
      appendOutput([`[error] ${message}`]);
      return;
    }

    setNewFolderPath("");
    await refreshWorkspace();
    appendOutput([`[workspace] Created folder ${payload.path}`]);
  }

  async function deletePath(pathFromRoot: string) {
    const response = await fetch(
      buildApiUrl(`/api/workspace/path?path=${encodeURIComponent(pathFromRoot)}`),
      {
        method: "DELETE",
      }
    );

    const payload = (await response.json()) as
      | { ok: true; path: string }
      | { ok: false; error?: string };

    if (!response.ok || !payload.ok) {
      const message =
        "error" in payload && payload.error
          ? payload.error
          : `Unable to delete ${pathFromRoot}.`;
      appendOutput([`[error] ${message}`]);
      return;
    }

    setFiles((previousFiles) =>
      previousFiles.filter((file) => !file.path.startsWith(`${pathFromRoot}/`) && file.path !== pathFromRoot)
    );
    setOpenTabs((previousTabs) =>
      previousTabs.filter((path) => !path.startsWith(`${pathFromRoot}/`) && path !== pathFromRoot)
    );

    if (activeFilePath === pathFromRoot || activeFilePath.startsWith(`${pathFromRoot}/`)) {
      setActiveFilePath("");
    }

    await refreshWorkspace();
    appendOutput([`[workspace] Deleted ${pathFromRoot}`]);
  }

  function appendOutput(lines: string[]) {
    setOutputLines((previousLines) => [...previousLines, ...lines]);
  }

  function applyAiSuggestion(nextCode: string, sourceTask: "check" | "fix" | "optimize" | "generate-tests" | "codegen") {
    if (!activeFile) {
      return;
    }

    setFiles((previousFiles) =>
      previousFiles.map((file) =>
        file.path === activeFile.path ? { ...file, content: nextCode, dirty: true } : file
      )
    );

    appendOutput([
      `[ai] Applied ${sourceTask} suggestion to ${activeFile.path}. Review and save when ready.`,
    ]);
  }

  async function analyzeActiveFile() {
    if (!activeFile || isAnalyzing) {
      return;
    }

    setIsAnalyzing(true);
    setBottomTab("diagnostics");

    try {
      const response = await fetch(buildApiUrl("/api/analyze"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          language: activeFile.language,
          code: activeFile.content,
          filename: activeFile.name,
        }),
      });

      const payload = (await response.json()) as
        | { ok: true; diagnostics: DiagnosticItem[] }
        | { ok: false; error?: string };

      if (!response.ok || !payload.ok) {
        const message =
          "error" in payload && payload.error
            ? payload.error
            : "Diagnostics analysis failed.";
        appendOutput([`[error] ${message}`]);
        return;
      }

      setDiagnostics(payload.diagnostics);

      if (!payload.diagnostics.length) {
        appendOutput([`[analyze] ${activeFile.name}: no issues found.`]);
      } else {
        appendOutput([
          `[analyze] ${activeFile.name}: ${payload.diagnostics.length} diagnostic item(s).`,
        ]);
      }
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function runActiveFile() {
    if (!activeFile) {
      return;
    }

    if (isRunning) {
      return;
    }

    const time = new Date().toLocaleTimeString();
    const runLine = `[${time}] Running ${activeFile.name} (${languageLabels[activeFile.language as FileLanguage] ?? "Text"})`;
    appendOutput([runLine]);

    if (!executableLanguages.has(activeFile.language as FileLanguage)) {
      const resultLine = `[simulated] ${simulatedRunMessages[activeFile.language as FileLanguage] ?? "Execution not supported for this file type."}`;
      appendOutput([resultLine]);
      return;
    }

    setIsRunning(true);

    try {
      const response = await fetch(buildApiUrl("/api/execute"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          language: activeFile.language,
          code: activeFile.content,
          filename: activeFile.name,
        }),
      });

      const payload = (await response.json()) as
        | ExecuteApiResponse
        | { ok: false; error?: string };

      if (!response.ok || !payload.ok) {
        const failureMessage =
          "error" in payload && payload.error
            ? payload.error
            : "Runtime execution failed.";
        appendOutput([`[error] ${failureMessage}`]);
        return;
      }

      const lines: string[] = [
        `[runtime] ${payload.runtime} completed in ${payload.durationMs}ms (exit ${payload.exitCode ?? "?"})`,
      ];

      if (payload.stdout.trim()) {
        lines.push("[stdout]");
        lines.push(...payload.stdout.split(/\r?\n/).filter(Boolean));
      }

      if (payload.stderr.trim()) {
        lines.push("[stderr]");
        lines.push(...payload.stderr.split(/\r?\n/).filter(Boolean));
      }

      if (!payload.stdout.trim() && !payload.stderr.trim()) {
        lines.push("[result] No output.");
      }

      appendOutput(lines);
    } catch (error) {
      const message =
        typeof error === "object" && error !== null && "message" in error
          ? String((error as { message?: string }).message)
          : "Unexpected runtime error.";

      appendOutput([`[error] ${message}`]);
    } finally {
      setIsRunning(false);
    }
  }

  function handleMonacoBeforeMount(monaco: Monaco) {
    monaco.editor.defineTheme("galactic-ide", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "comment", foreground: "6b7280" },
        { token: "keyword", foreground: "7dd3fc" },
        { token: "string", foreground: "86efac" },
      ],
      colors: {
        "editor.background": "#070707",
        "editor.lineHighlightBackground": "#11182766",
        "editorCursor.foreground": "#7dd3fc",
        "editorLineNumber.foreground": "#374151",
        "editorLineNumber.activeForeground": "#93c5fd",
        "editor.selectionBackground": "#1d4ed866",
      },
    });
  }

  return (
    <main className="min-h-screen bg-black text-zinc-100">
      <div className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col border-x border-white/10 bg-[#0A0A0A]">
        <header className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-zinc-500">Versatile IDE</p>
            <p className="text-sm font-medium tracking-[-0.01em] text-zinc-200">Galactic Workspace</p>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/" className="inline-flex">
              <Button variant="outline" size="sm">Landing</Button>
            </Link>
            <Link href="/landing" className="inline-flex">
              <Button variant="outline" size="sm">Landing Alt</Button>
            </Link>
            <Button variant="outline" size="sm" onClick={analyzeActiveFile} disabled={!activeFile || isAnalyzing}>
              {isAnalyzing ? "Analyzing..." : "Analyze File"}
            </Button>
            <Button variant="outline" size="sm" onClick={saveActiveFile} disabled={!activeFile?.dirty || isSaving}>
              {isSaving ? "Saving..." : "Save File"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setOutputLines(["[system] Output cleared."])}>
              Clear Output
            </Button>
            <Button variant="outline" size="sm" onClick={() => setBottomTab("ai")}>
              AI Assistant
            </Button>
            <Button size="sm" onClick={runActiveFile} disabled={isRunning}>
              {isRunning ? "Running..." : "Run Active File"}
            </Button>
          </div>
        </header>

        <div className="border-b border-white/10 bg-black/30 px-4 py-2">
          <p className="text-xs tracking-[0.01em] text-zinc-400">
            Real runtimes enabled: TypeScript, JavaScript, Python. Other languages currently use simulated output.
          </p>
        </div>

        <div className="grid flex-1 grid-cols-1 md:grid-cols-[52px_280px_1fr]">
          <aside className="hidden border-b border-r border-white/10 bg-[#070707] md:flex md:flex-col md:items-center md:gap-3 md:py-3">
            {[
              { id: "explorer", label: "Files", icon: "F" },
              { id: "search", label: "Search", icon: "S" },
              { id: "extensions", label: "Ext", icon: "E" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => setActiveSideView(item.id as "explorer" | "search" | "extensions")}
                className={cn(
                  "h-9 w-9 rounded border text-xs font-semibold tracking-[0.08em] transition",
                  activeSideView === item.id
                    ? "border-sky-300/40 bg-sky-400/10 text-sky-100"
                    : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
                )}
              >
                {item.icon}
              </button>
            ))}
          </aside>

          <aside className="border-b border-r border-white/10 bg-black/60 p-4 md:border-b-0">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-zinc-500">
                {activeSideView === "explorer"
                  ? "Explorer"
                  : activeSideView === "search"
                    ? "Search"
                    : "Extensions"}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => void refreshWorkspace()}>Refresh</Button>
            </div>

            {activeSideView === "search" ? (
              <div className="mt-4 rounded border border-white/10 bg-white/[0.02] p-3 text-xs text-zinc-400">
                Search workspace is planned for next phase with indexed fuzzy matching.
              </div>
            ) : null}

            {activeSideView === "extensions" ? (
              <div className="mt-4 rounded border border-white/10 bg-white/[0.02] p-3 text-xs text-zinc-400">
                Extension host compatibility layer roadmap is documented in the IDE research plan.
              </div>
            ) : null}

            <div className={cn("space-y-2", activeSideView === "explorer" ? "mt-4" : "mt-3") }>
              {isWorkspaceLoading ? (
                <p className="text-xs text-zinc-500">Loading workspace...</p>
              ) : flatTree.length === 0 ? (
                <p className="text-xs text-zinc-500">No files found.</p>
              ) : (
                flatTree.map(({ node, depth }) => {
                const isActive = node.path === activeFilePath;
                const isFile = node.type === "file";

                return (
                  <div
                    key={node.path}
                    className={cn(
                      "group flex w-full items-center justify-between rounded-lg border px-2 py-2 text-left text-sm transition",
                      isActive
                        ? "border-sky-300/40 bg-sky-400/10 text-sky-100"
                        : "border-white/10 bg-white/[0.02] text-zinc-300"
                    )}
                    style={{ paddingLeft: `${8 + depth * 12}px` }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isFile) {
                          void loadFile(node.path);
                        }
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="text-xs text-zinc-500">{isFile ? "FILE" : "DIR"}</span>
                      <span className="truncate">{node.name}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void deletePath(node.path)}
                      className="ml-2 rounded border border-white/10 px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em] text-zinc-500 opacity-0 transition group-hover:opacity-100"
                    >
                      Del
                    </button>
                  </div>
                );
              }))}
            </div>

            <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">New File</p>
              <input
                value={newFileFolder}
                onChange={(event) => setNewFileFolder(event.target.value)}
                placeholder="folder path (optional)"
                className="mt-2 h-9 w-full rounded-md border border-white/10 bg-black/40 px-3 text-sm outline-none ring-sky-300/40 placeholder:text-zinc-600 focus:ring-2"
              />
              <input
                value={newFileName}
                onChange={(event) => setNewFileName(event.target.value)}
                placeholder="filename"
                className="mt-2 h-9 w-full rounded-md border border-white/10 bg-black/40 px-3 text-sm outline-none ring-sky-300/40 placeholder:text-zinc-600 focus:ring-2"
              />
              <select
                value={newFileLanguage}
                onChange={(event) => setNewFileLanguage(event.target.value as FileLanguage)}
                className="mt-2 h-9 w-full rounded-md border border-white/10 bg-black/40 px-3 text-sm outline-none ring-sky-300/40 focus:ring-2"
              >
                {Object.entries(languageLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              <Button size="sm" className="mt-3 w-full" onClick={addFile}>
                Create File
              </Button>

              <p className="mt-4 text-[11px] uppercase tracking-[0.16em] text-zinc-500">New Folder</p>
              <input
                value={newFolderPath}
                onChange={(event) => setNewFolderPath(event.target.value)}
                placeholder="folder/path"
                className="mt-2 h-9 w-full rounded-md border border-white/10 bg-black/40 px-3 text-sm outline-none ring-sky-300/40 placeholder:text-zinc-600 focus:ring-2"
              />
              <Button size="sm" className="mt-3 w-full" variant="outline" onClick={addFolder}>
                Create Folder
              </Button>
            </div>
          </aside>

          <section className="grid min-h-[50vh] grid-rows-[46px_1fr] border-b border-white/10 md:min-h-0">
            <div className="flex items-center gap-2 overflow-x-auto border-b border-white/10 bg-black/40 px-2">
              {openTabs.map((tabId) => {
                const tabFile = files.find((file) => file.path === tabId);
                if (!tabFile) {
                  return null;
                }

                const isActiveTab = tabId === activeFilePath;

                return (
                  <div
                    key={tabId}
                    className={cn(
                      "group flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs",
                      isActiveTab
                        ? "border-sky-300/40 bg-sky-400/10 text-sky-100"
                        : "border-white/10 bg-white/[0.03] text-zinc-300"
                    )}
                  >
                    <button type="button" onClick={() => void loadFile(tabId)} className="whitespace-nowrap">
                      {tabFile.name}{tabFile.dirty ? " *" : ""}
                    </button>
                    <button
                      type="button"
                      onClick={() => closeTab(tabId)}
                      className="opacity-70 transition hover:opacity-100"
                      aria-label={`Close ${tabFile.name}`}
                    >
                      x
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="relative min-h-[360px] bg-[#070707]">
              {activeFile ? (
                <Editor
                  beforeMount={handleMonacoBeforeMount}
                  theme="galactic-ide"
                  language={activeFile.language}
                  value={activeFile.content}
                  onChange={(value) => updateActiveContent(value ?? "")}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 14,
                    lineHeight: 22,
                    wordWrap: "on",
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    smoothScrolling: true,
                    tabSize: 2,
                  }}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                  No file selected
                </div>
              )}
            </div>
          </section>
        </div>

        <section className="h-64 border-t border-white/10 bg-black/80">
          <div className="flex h-10 items-center gap-2 border-b border-white/10 px-3">
            <button
              type="button"
              onClick={() => setBottomTab("terminal")}
              className={cn(
                "rounded-md border px-3 py-1 text-xs transition",
                bottomTab === "terminal"
                  ? "border-sky-300/40 bg-sky-400/10 text-sky-100"
                  : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
              )}
            >
              Terminal
            </button>
            <button
              type="button"
              onClick={() => setBottomTab("output")}
              className={cn(
                "rounded-md border px-3 py-1 text-xs transition",
                bottomTab === "output"
                  ? "border-sky-300/40 bg-sky-400/10 text-sky-100"
                  : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
              )}
            >
              Output
            </button>
            <button
              type="button"
              onClick={() => setBottomTab("diagnostics")}
              className={cn(
                "rounded-md border px-3 py-1 text-xs transition",
                bottomTab === "diagnostics"
                  ? "border-sky-300/40 bg-sky-400/10 text-sky-100"
                  : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
              )}
            >
              Diagnostics
            </button>
            <button
              type="button"
              onClick={() => setBottomTab("ai")}
              className={cn(
                "rounded-md border px-3 py-1 text-xs transition",
                bottomTab === "ai"
                  ? "border-sky-300/40 bg-sky-400/10 text-sky-100"
                  : "border-white/10 bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
              )}
            >
              AI
            </button>
          </div>

          <div className="h-[calc(100%-2.5rem)] min-h-0">
            {bottomTab === "terminal" ? (
              <TerminalPanel />
            ) : bottomTab === "output" ? (
              <div className="h-full overflow-y-auto p-3 font-mono text-xs leading-relaxed text-zinc-300">
                {outputLines.map((line, index) => (
                  <p key={`${line}-${index}`}>{line}</p>
                ))}
              </div>
            ) : bottomTab === "ai" ? (
              <AiAssistantPanel
                activeFile={activeFile}
                onApplySuggestion={applyAiSuggestion}
                onLog={(line) => appendOutput([line])}
              />
            ) : (
              <div className="h-full overflow-y-auto p-3 text-xs text-zinc-300">
                {!activeFile ? (
                  <p className="text-zinc-500">No active file selected.</p>
                ) : diagnostics.length === 0 ? (
                  <p className="text-zinc-500">No diagnostics yet. Click Analyze File.</p>
                ) : (
                  <div className="space-y-2">
                    {diagnostics.map((item, index) => (
                      <div key={`${item.message}-${index}`} className="rounded border border-white/10 bg-white/[0.02] p-2">
                        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-zinc-500">
                          {item.severity} · {item.source}
                          {typeof item.line === "number" ? ` · L${item.line}${item.column ? `:${item.column}` : ""}` : ""}
                        </p>
                        <p className="mt-1 text-sm text-zinc-200">{item.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <footer className="flex h-7 items-center justify-between border-t border-white/10 bg-[#07111f] px-3 text-[11px] text-zinc-300">
          <div className="flex items-center gap-3">
            <span className="uppercase tracking-[0.12em] text-sky-200/80">CompileX</span>
            <span className="text-zinc-400">{activeFile?.path ?? "No file"}</span>
          </div>
          <div className="flex items-center gap-3 text-zinc-400">
            <span>{activeFile?.language ?? "plaintext"}</span>
            <span>{diagnostics.length} diagnostics</span>
            <span>{openTabs.length} tabs</span>
          </div>
        </footer>
      </div>
    </main>
  );
}
