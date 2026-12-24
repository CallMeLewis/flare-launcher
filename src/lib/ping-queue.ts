const CHUNK_SIZE = 12;

// Keep urgent and normal work separate so moving a visible row costs one deletion,
// even with thousands of pending queries. In-flight IDs remain reserved until they finish.
export class PingQueue {
  private urgent = new Set<string>();
  private normal = new Set<string>();
  private inFlight = new Set<string>();

  add(ids: string[], urgent: boolean) {
    for (const id of ids) {
      if (this.inFlight.has(id) || this.urgent.has(id)) continue;
      if (urgent) this.normal.delete(id);
      (urgent ? this.urgent : this.normal).add(id);
    }
  }

  take() {
    const chunk: string[] = [];
    for (const queue of [this.urgent, this.normal]) {
      for (const id of queue) {
        queue.delete(id);
        this.inFlight.add(id);
        chunk.push(id);
        if (chunk.length === CHUNK_SIZE) return chunk;
      }
    }
    return chunk;
  }

  finish(chunk: string[]) {
    for (const id of chunk) this.inFlight.delete(id);
  }
}
