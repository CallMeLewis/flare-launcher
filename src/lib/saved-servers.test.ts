import * as fc from "fast-check";
import { expect, it, vi } from "vitest";
import { replaceRows, savedLookups } from "./saved-servers";
import type { ServerRow } from "./types";

const row = (id: string) => ({ id, players: 40 }) as ServerRow;

it("checks every saved address once, within the native limit, and drops stale replies", async () => {
  const round = savedLookups([row("listed")]);
  const ids = Array.from({ length: 65 }, (_, i) => String(i));
  let rows = [row("0"), row("other")];
  const query = vi.fn<(ids: string[]) => Promise<ServerRow[]>>(async (batch: string[]) =>
    batch
      .slice(0, 64)
      .filter((id) => id !== "0")
      .map(row),
  );
  const apply = (requested: Set<string>, found: ServerRow[]) => {
    rows = replaceRows(rows, found, requested);
  };
  await round.refresh(["listed", ...ids, "1"], query, apply, () => true);
  await round.refresh(ids, query, apply, () => true);
  expect(query.mock.calls.map(([batch]) => batch.length)).toEqual([64, 1]);
  expect(rows.map((r) => r.id)).toEqual(["other", ...ids.slice(1)]);
});

it("preserves a newer address lookup and ignores replies from a previous list", async () => {
  const round = savedLookups([]);
  const apply = vi.fn<(ids: Set<string>, found: ServerRow[]) => void>();
  let current = true;
  const first = round.refresh(
    ["a", "b"],
    async () => [row("a")],
    apply,
    () => current,
  );
  round.rememberAddress("a");
  await first;
  expect(apply).toHaveBeenCalledWith(new Set(["b"]), []);
  const late = round.refresh(
    ["c"],
    async () => [row("c")],
    apply,
    () => current,
  );
  current = false;
  await late;
  expect(apply).toHaveBeenCalledOnce();
});

it("refreshes each requested address once and preserves unrelated rows", () => {
  const ids = fc.uniqueArray(fc.integer({ min: 1, max: 30 }).map(String));
  fc.assert(
    fc.property(ids, ids, (existing, requested) => {
      const found = requested.map((id) => ({ ...row(id), players: 12 }));
      const result = replaceRows(existing.map(row), found);
      expect(result).toEqual([...existing.filter((id) => !requested.includes(id)).map(row), ...found]);
      expect(replaceRows(result, found)).toEqual(result);
    }),
  );
});
