# CompileX IDE Research (VS Code-Like Architecture)

## Goal
Build a web IDE that approaches VS Code ergonomics while supporting broad language development workflows.

## Authoritative Baselines Researched
- Monaco Editor: https://microsoft.github.io/monaco-editor/
- Language Server Protocol (LSP): https://microsoft.github.io/language-server-protocol/
- Debug Adapter Protocol (DAP): https://microsoft.github.io/debug-adapter-protocol/
- VS Code Extension API model: https://code.visualstudio.com/api
- Open VSX extension ecosystem: https://open-vsx.org/
- Theia architecture reference (VS Code-compatible platform): https://theia-ide.org/docs/

## Core IDE Stack (Recommended)
1. Workbench shell
- App Router + React + TypeScript
- Multi-pane layout (activity bar, side bar, editor area, panel, status bar)

2. Editor engine
- Monaco Editor for code editing, IntelliSense hooks, diagnostics markers, diff editor

3. Language intelligence
- LSP bridge service (JSON-RPC over WebSocket)
- Per-language LSP servers (examples):
  - TypeScript: tsserver
  - Python: Pyright/Pylance backend equivalent
  - Go: gopls
  - Rust: rust-analyzer
  - Java: Eclipse JDT LS
  - C/C++: clangd

4. Debugging
- DAP gateway between IDE UI and language debug adapters

5. Runtime execution
- Sandboxed execution workers (containerized) per language
- Resource quotas, timeout, output throttling

6. Terminal
- xterm frontend + server session manager

7. File/workspace layer
- Persistent workspace FS APIs
- Watchers, file events, search indexing

8. Extension model
- Open VSX-compatible extension ingestion (long-term)
- Capability-scoped extension host process

## VS Code Similarity Matrix
- Activity bar: implemented
- Explorer tree + tabs: implemented
- Terminal panel: implemented
- Output panel: implemented
- Diagnostics panel: implemented
- Status bar: implemented
- Persistent workspace: implemented
- Language diagnostics: partial
- Debugger (DAP): not implemented
- Extension host: not implemented
- SCM/Git panel: not implemented

## Language Integration Strategy
### Level 1 (Done/Started)
- Execute API support: TypeScript, JavaScript, Python, Go, Rust, Java, C++, C
- Analyze API support: TypeScript, JavaScript, Python, Go, Rust, Java, C++, C

### Level 2 (Next)
- Monaco diagnostics markers from Analyze API
- Jump-to-line from diagnostics list
- Per-language formatter hooks

### Level 3 (Production-grade)
- LSP servers and streaming diagnostics/completion/hover/rename/refs
- DAP integration for breakpoints, call stack, variables

## Security and Isolation Requirements
- Run untrusted code only inside isolated containers/VM sandboxes
- No host filesystem write access beyond workspace volume
- CPU/memory/network policies per run
- Strict execution timeout and output caps
- Session and token-based API authorization

## Performance Requirements
- Debounced diagnostics
- Incremental file sync to language services
- Background indexing for search/symbols
- Lazy-load non-critical workbench panes

## Recommended Build Order
1. Diagnostics markers + click-through diagnostics
2. Workspace search and symbols index
3. LSP bridge (TS/Python first)
4. LSP for Go/Rust/Java/C++
5. DAP for Node/Python then Go/Rust
6. Extension host foundation + Open VSX integration
7. SCM and collaboration features

## Current Decision
CompileX should remain Monaco + custom APIs now, while adopting LSP/DAP interfaces to stay compatible with VS Code-like language/debug architecture over time.
