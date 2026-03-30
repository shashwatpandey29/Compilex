type WindowState = {
  count: number;
  resetAt: number;
};

const windows = new Map<string, WindowState>();

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: number;
};

export function checkRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const current = windows.get(key);

  if (!current || current.resetAt <= now) {
    const state: WindowState = {
      count: 1,
      resetAt: now + windowMs,
    };
    windows.set(key, state);
    return {
      allowed: true,
      remaining: Math.max(0, limit - state.count),
      resetAt: state.resetAt,
    };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: current.resetAt,
    };
  }

  current.count += 1;
  windows.set(key, current);

  return {
    allowed: true,
    remaining: Math.max(0, limit - current.count),
    resetAt: current.resetAt,
  };
}
