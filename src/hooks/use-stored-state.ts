import { useCallback, useState } from "react";

/** Whether a stored value is the same kind as its fallback: a list, an object or the same type of value. */
export function sameKind(value: unknown, fallback: unknown): boolean {
  if (Array.isArray(fallback)) return Array.isArray(value);
  if (typeof fallback === "object" && fallback !== null)
    return typeof value === "object" && value !== null && !Array.isArray(value);
  return typeof value === typeof fallback;
}

export function storedValue(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storeValue(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be disabled or full.
  }
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = storedValue(key);
    if (raw === null) return fallback;
    const value: unknown = JSON.parse(raw);
    // A damaged value would otherwise break the launcher on every start.
    return sameKind(value, fallback) ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}

/** `useState` that survives restarts by mirroring its value to localStorage. */
export function useStoredState<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => read(key, fallback));

  const update = useCallback(
    (next: T | ((current: T) => T)) => {
      setValue((current) => {
        const resolved = typeof next === "function" ? (next as (current: T) => T)(current) : next;
        try {
          storeValue(key, JSON.stringify(resolved));
        } catch {
          // Keep non-serialisable values in memory.
        }
        return resolved;
      });
    },
    [key],
  );

  return [value, update] as const;
}
