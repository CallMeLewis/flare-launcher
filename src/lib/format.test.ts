import { describe, expect, it } from "vitest";
import {
  downloadBytes,
  downloadFraction,
  downloadRate,
  formatWorkshopDate,
  remainingTime,
  formatAgo,
  formatBytes,
  joinAddress,
  joinLink,
  readableServerName,
  withReportedSizes,
} from "./format";
import type { ModProgress } from "./types";

describe("formatBytes", () => {
  it("picks a readable unit", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(900)).toBe("900 B");
    expect(formatBytes(1536)).toBe("2 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatBytes(1.4 * 1024 ** 3)).toBe("1.4 GB");
  });
});

it("shows accurate totals and compact individual download sizes", () => {
  expect(formatBytes(1.12 * 1024 ** 3, "total")).toBe("1.12 GB");
  expect(formatBytes(1.12 * 1024 ** 3, "compact")).toBe("1.1 GB");
  expect(formatBytes(18 * 1024 ** 2, "compact")).toBe("18 MB");
});

it("only estimates an advancing download with a known interval", () => {
  expect(downloadRate(30, 60, 1500)).toBe(20);
  expect(downloadRate(60, 60, 1500)).toBeNull();
  expect(downloadRate(60, 20, 1500)).toBeNull();
  expect(downloadRate(60, 80, 0)).toBeNull();
  expect(remainingTime(585, 20)).toBe("About 30 sec left");
  expect(remainingTime(1800, 20)).toBe("About 2 min left");
});

it("uses calendar days for Workshop dates, falling back to a date after four weeks", () => {
  const now = new Date(2026, 2, 30, 0, 5);
  const when = (day: number) => formatWorkshopDate(new Date(2026, 2, day, 23, 5).getTime() / 1000, "en-GB", now);
  expect(when(30)).toBe("Today");
  expect(when(29)).toBe("Yesterday");
  expect(when(27)).toBe("3 days ago");
  expect(when(23)).toBe("Last week");
  expect(when(16)).toBe("2 weeks ago");
  expect(when(2)).toBe("2 Mar 2026");
});

describe("downloadFraction", () => {
  const mod = (status: ModProgress["status"], downloaded = 0, total = 0): ModProgress => ({
    id: 1,
    status,
    downloaded,
    total,
  });

  it("weights every mod equally", () => {
    expect(downloadFraction([mod("installed"), mod("downloading", 50, 100), mod("queued")])).toBeCloseTo(0.5);
  });

  it("handles mods whose size is not known yet", () => {
    expect(downloadFraction([mod("downloading"), mod("queued")])).toBe(0);
    expect(downloadFraction([])).toBe(0);
  });

  it("is complete once every mod is installed", () => {
    expect(downloadFraction([mod("installed"), mod("installed", 10, 10)])).toBe(1);
  });
});

describe("downloadBytes", () => {
  const mod = (id: number, status: ModProgress["status"], downloaded = 0, total = 0): ModProgress => ({
    id,
    status,
    downloaded,
    total,
  });

  it("adds up every mod, using Steam's size once it reports one", () => {
    const sizes = { 1: 100, 2: 1000, 3: 50 };
    expect(downloadBytes([mod(1, "installed"), mod(2, "downloading", 300, 800), mod(3, "queued")], sizes)).toEqual({
      downloaded: 400,
      total: 950,
    });
  });

  it("is unknown while any mod's size is", () => {
    expect(downloadBytes([mod(1, "queued"), mod(2, "queued")], { 1: 100 })).toBeNull();
    expect(downloadBytes([], {})).toBeNull();
  });
});

describe("withReportedSizes", () => {
  it("keeps Steam's size for a mod after it finishes", () => {
    const reported = withReportedSizes({ 1: 1000, 2: 50 }, [
      { id: 1, status: "downloading", downloaded: 10, total: 200 },
      { id: 2, status: "queued", downloaded: 0, total: 0 },
    ]);
    expect(reported).toEqual({ 1: 200, 2: 50 });
    const finished = [{ id: 1, status: "installed" as const, downloaded: 0, total: 0 }];
    expect(downloadBytes(finished, withReportedSizes(reported, finished))).toEqual({ downloaded: 200, total: 200 });
  });

  it("returns the same sizes when nothing new is reported", () => {
    const sizes = { 1: 100 };
    expect(withReportedSizes(sizes, [{ id: 1, status: "downloading", downloaded: 5, total: 100 }])).toBe(sizes);
  });
});

describe("joinLink", () => {
  it("shares the address players join on, not the query port", () => {
    const server = { ip: "1.2.3.4", gamePort: 2302 };
    expect(joinAddress(server)).toBe("1.2.3.4:2302");
    expect(joinLink(server)).toBe("https://flarelauncher.app/join/1.2.3.4:2302");
  });
});

describe("readableServerName", () => {
  const name = (name: string) => readableServerName({ name, ip: "192.0.2.1", gamePort: 2702 });

  it("uses the game address for invisible names", () => {
    expect(name("\u0001".repeat(63))).toBe("192.0.2.1:2702");
    expect(name(" \u200b ")).toBe("192.0.2.1:2702");
  });

  it("keeps multilingual names and emoji intact while removing controls", () => {
    expect(name("\u0001世界\r\nВыживание 👨‍🚀")).toBe("世界 Выживание 👨‍🚀");
  });
});

describe("formatAgo", () => {
  const now = 1_800_000_000_000;
  const ago = (seconds: number) => formatAgo(now / 1000 - seconds, now);

  it("picks minutes, hours or days", () => {
    expect(ago(10)).toBe("1 minute ago");
    expect(ago(25 * 60)).toBe("25 minutes ago");
    expect(ago(3 * 3600)).toBe("3 hours ago");
    expect(ago(86400)).toBe("yesterday");
    expect(ago(9 * 86400)).toBe("9 days ago");
  });
});
