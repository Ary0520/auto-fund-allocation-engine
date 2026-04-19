const store = new Map<string, { value: unknown; expiresAt: number }>();

export function get<T>(key: string): T | undefined {
  const entry = store.get(key);
  if (!entry || Date.now() > entry.expiresAt) return undefined;
  return entry.value as T;
}

export function set(key: string, value: unknown, ttlMs = 60_000): void {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}
