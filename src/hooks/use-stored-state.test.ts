import { describe, expect, it, vi } from "vitest";
import { sameKind, storedValue, storeValue } from "./use-stored-state";

describe("sameKind", () => {
  it("accepts a value of the fallback's kind", () => {
    expect(sameKind(["1.2.3.4:2303"], [])).toBe(true);
    expect(sameKind({ key: "ping" }, { key: "players" })).toBe(true);
    expect(sameKind(true, false)).toBe(true);
  });

  it("turns down a damaged value", () => {
    expect(sameKind(null, [])).toBe(false);
    expect(sameKind({}, [])).toBe(false);
    expect(sameKind(null, { key: "players" })).toBe(false);
    expect(sameKind([], {})).toBe(false);
    expect(sameKind("yes", false)).toBe(false);
  });
});

it("can start and change settings when the webview denies access to storage", () => {
  const denied = () => {
    throw new Error("Storage unavailable");
  };
  vi.stubGlobal("localStorage", { getItem: denied, setItem: denied, removeItem: denied });
  try {
    expect(storedValue("settings")).toBeNull();
    expect(() => storeValue("settings", "{}")).not.toThrow();
    expect(() => storeValue("flag", null)).not.toThrow();
  } finally {
    vi.unstubAllGlobals();
  }
});
