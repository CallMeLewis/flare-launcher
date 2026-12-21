import type { ServerRow } from "./types";

// Matches MAX_SAVED in lan.rs. Larger requests are silently truncated.
const BATCH_SIZE = 64;

export function replaceRows(rows: ServerRow[], found: ServerRow[], requested = new Set(found.map((row) => row.id))) {
  return [...rows.filter((row) => !requested.has(row.id)), ...found];
}

/** One round of direct lookups per public list, including any servers newly saved during that round. */
export function savedLookups(list: ServerRow[]) {
  const asked = new Set(list.map((row) => row.id));
  const direct = new Set<string>();
  return {
    list,
    rememberAddress(id: string) {
      direct.add(id);
      asked.add(id);
    },
    async refresh(
      saved: string[],
      query: (ids: string[]) => Promise<ServerRow[]>,
      apply: (requested: Set<string>, found: ServerRow[]) => void,
      current: () => boolean,
    ) {
      const ids = [...new Set(saved)].filter((id) => !asked.has(id));
      for (const id of ids) asked.add(id);
      for (let i = 0; i < ids.length && current(); i += BATCH_SIZE) {
        const batch = ids.slice(i, i + BATCH_SIZE);
        const found = await query(batch).catch(() => null);
        if (!found || !current()) continue;
        const requested = new Set(batch.filter((id) => !direct.has(id)));
        apply(
          requested,
          found.filter((row) => requested.has(row.id)),
        );
      }
    },
  };
}
