import { randomUUID } from "node:crypto";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { platform } from "node:os";

type ShellKind = "powershell" | "bash" | "sh";

type OutputChunk = {
  index: number;
  data: string;
};

type TerminalSession = {
  id: string;
  shell: ShellKind;
  cwd: string;
  process: ChildProcessWithoutNullStreams;
  chunks: OutputChunk[];
  nextIndex: number;
  lastActivity: number;
  closed: boolean;
  exitCode: number | null;
};

type TerminalStore = {
  sessions: Map<string, TerminalSession>;
  cleanupTimer: NodeJS.Timeout | null;
};

export type TerminalSessionInfo = {
  sessionId: string;
  shell: ShellKind;
  cwd: string;
};

export type TerminalOutputSnapshot = {
  chunks: string[];
  cursor: number;
  closed: boolean;
  exitCode: number | null;
};

const MAX_STORED_CHUNKS = 2400;
const IDLE_TIMEOUT_MS = 20 * 60 * 1000;

declare global {
  var __versatileTerminalStore: TerminalStore | undefined;
}

function getStore(): TerminalStore {
  if (!global.__versatileTerminalStore) {
    global.__versatileTerminalStore = {
      sessions: new Map<string, TerminalSession>(),
      cleanupTimer: null,
    };
  }

  const store = global.__versatileTerminalStore;
  if (!store.cleanupTimer) {
    store.cleanupTimer = setInterval(() => {
      const now = Date.now();

      for (const [sessionId, session] of store.sessions) {
        const isIdle = now - session.lastActivity > IDLE_TIMEOUT_MS;
        if (!isIdle) {
          continue;
        }

        try {
          if (!session.closed) {
            session.process.kill("SIGTERM");
          }
        } finally {
          store.sessions.delete(sessionId);
        }
      }
    }, 60_000);
  }

  return store;
}

function resolveShell(): { command: string; args: string[]; kind: ShellKind } {
  if (platform() === "win32") {
    return {
      command: "powershell.exe",
      args: ["-NoLogo"],
      kind: "powershell",
    };
  }

  if (platform() === "linux" || platform() === "darwin") {
    return {
      command: "bash",
      args: ["-i"],
      kind: "bash",
    };
  }

  return {
    command: "sh",
    args: ["-i"],
    kind: "sh",
  };
}

function pushChunk(session: TerminalSession, data: string) {
  if (!data) {
    return;
  }

  session.chunks.push({
    index: session.nextIndex,
    data,
  });
  session.nextIndex += 1;
  session.lastActivity = Date.now();

  if (session.chunks.length > MAX_STORED_CHUNKS) {
    session.chunks.splice(0, session.chunks.length - MAX_STORED_CHUNKS);
  }
}

export function createTerminalSession(): TerminalSessionInfo {
  const store = getStore();
  const shell = resolveShell();
  const child = spawn(shell.command, shell.args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: "pipe",
    shell: false,
    windowsHide: true,
  });

  const sessionId = randomUUID();
  const session: TerminalSession = {
    id: sessionId,
    shell: shell.kind,
    cwd: process.cwd(),
    process: child,
    chunks: [],
    nextIndex: 0,
    lastActivity: Date.now(),
    closed: false,
    exitCode: null,
  };

  child.stdout.on("data", (buffer: Buffer) => {
    pushChunk(session, buffer.toString("utf8"));
  });

  child.stderr.on("data", (buffer: Buffer) => {
    pushChunk(session, buffer.toString("utf8"));
  });

  child.on("close", (code) => {
    session.closed = true;
    session.exitCode = code;
    pushChunk(session, `\r\n[process exited with code ${code ?? "unknown"}]\r\n`);
  });

  child.on("error", (error) => {
    session.closed = true;
    session.exitCode = 1;
    pushChunk(session, `\r\n[terminal error] ${error.message}\r\n`);
  });

  store.sessions.set(sessionId, session);

  return {
    sessionId,
    shell: shell.kind,
    cwd: session.cwd,
  };
}

export function writeToTerminalSession(sessionId: string, input: string): boolean {
  const store = getStore();
  const session = store.sessions.get(sessionId);
  if (!session || session.closed) {
    return false;
  }

  session.lastActivity = Date.now();
  session.process.stdin.write(input);
  return true;
}

export function readTerminalSessionOutput(
  sessionId: string,
  cursor: number
): TerminalOutputSnapshot | null {
  const store = getStore();
  const session = store.sessions.get(sessionId);
  if (!session) {
    return null;
  }

  const safeCursor = Number.isFinite(cursor) && cursor >= 0 ? Math.floor(cursor) : 0;

  const chunks = session.chunks
    .filter((entry) => entry.index >= safeCursor)
    .map((entry) => entry.data);

  session.lastActivity = Date.now();

  return {
    chunks,
    cursor: session.nextIndex,
    closed: session.closed,
    exitCode: session.exitCode,
  };
}

export function closeTerminalSession(sessionId: string): boolean {
  const store = getStore();
  const session = store.sessions.get(sessionId);
  if (!session) {
    return false;
  }

  if (!session.closed) {
    session.closed = true;
    session.process.kill("SIGTERM");
  }

  store.sessions.delete(sessionId);
  return true;
}
