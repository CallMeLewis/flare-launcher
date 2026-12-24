import { afterEach, expect, it, vi } from "vitest";
import { fetchServers } from "./preview-backend";

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([503, 200])("never tries another provider on an unavailable or invalid list (HTTP %i)", async (status) => {
  const request = vi.fn<typeof fetch>(async () => Response.json({ format: 99 }, { status }));
  vi.stubGlobal("fetch", request);

  await expect(fetchServers()).rejects.toThrow(status === 503 ? "503" : "format 99");
  expect(request.mock.calls).toEqual([
    ["https://servers.darkzone.dev/v1/servers", { redirect: "error" }],
    ["https://servers.darkzone.dev/v1/live", { redirect: "error" }],
  ]);
});
