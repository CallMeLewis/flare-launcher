import { expect, it } from "vitest";
import { PingQueue } from "./ping-queue";

it("promotes pending rows without duplicating an active request", () => {
  const queue = new PingQueue();
  const ids = Array.from({ length: 10000 }, (_, i) => String(i));
  queue.add(ids, false);
  const sent = Array.from({ length: 8 }, () => queue.take()).flat();
  queue.add(["9999", "0", "9999"], true);
  const next = queue.take();
  expect(next[0]).toBe("9999");
  sent.push(...next);
  for (let chunk = queue.take(); chunk.length; chunk = queue.take()) sent.push(...chunk);
  expect(sent).toHaveLength(ids.length);
  expect(new Set(sent)).toEqual(new Set(ids));
  queue.finish(["0"]);
  queue.add(["0"], true);
  expect(queue.take()).toEqual(["0"]);
});
