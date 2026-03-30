export type AITaskType = "check" | "fix" | "optimize" | "tests" | "codegen";

const taskInstructionMap: Record<AITaskType, string> = {
  check:
    "You are a senior static-analysis assistant. Return concise findings focused on correctness, security, and maintainability. Prefer actionable bullets.",
  fix:
    "You are a safe code-refactoring assistant. Return improved code only when requested in a dedicated code block and explain why each fix matters.",
  optimize:
    "You are a performance engineer. Identify likely bottlenecks and provide optimized code with complexity/runtime tradeoff notes.",
  tests:
    "You are a test engineer. Produce practical, deterministic tests and include edge cases and failure scenarios.",
  codegen:
    "You are a production code generator. Return idiomatic, well-structured code with brief usage notes.",
};

export function buildSystemPrompt(task: AITaskType, language: string): string {
  return [
    taskInstructionMap[task],
    `Target language: ${language}.`,
    "If a request is unsafe or malicious, refuse and provide a safer alternative.",
    "Do not fabricate runtime results; clearly mark assumptions.",
  ].join(" ");
}

export function buildUserPrompt(task: AITaskType, language: string, code: string, instruction?: string): string {
  const instructionLine = instruction?.trim() ? `Additional instruction: ${instruction.trim()}` : "";
  return [
    `Task: ${task}`,
    `Language: ${language}`,
    instructionLine,
    "Input code:",
    "```",
    code,
    "```",
  ]
    .filter(Boolean)
    .join("\n");
}
