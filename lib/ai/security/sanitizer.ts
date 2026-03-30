const secretPatterns: RegExp[] = [
  /sk-[a-zA-Z0-9]{16,}/g,
  /AIza[0-9A-Za-z\-_]{30,}/g,
  /(?:api|access|secret|token|key)[\s"'=:_-]*[A-Za-z0-9_\-]{16,}/gi,
];

export function containsLikelySecret(text: string): boolean {
  return secretPatterns.some((pattern) => pattern.test(text));
}

export function redactLikelySecrets(text: string): string {
  let result = text;
  for (const pattern of secretPatterns) {
    result = result.replace(pattern, "[REDACTED_SECRET]");
  }
  return result;
}
