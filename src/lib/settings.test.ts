import * as fc from "fast-check";
import { expect, it } from "vitest";
import { launchArgs } from "./launch-options";
import { DEFAULT_SETTINGS, restoreSettings, suggestedScale } from "./settings";
import type { Settings } from "./types";

it("defaults to private Discord activity and respects saved choices", () => {
  expect(restoreSettings({})).toMatchObject({ discordStatus: false, liveQueries: true, rememberRecent: true });
  expect(restoreSettings({ discordStatus: true, liveQueries: false, rememberRecent: false })).toMatchObject({
    discordStatus: true,
    liveQueries: false,
    rememberRecent: false,
  });
});
it.each(["-PASSWORD=test", '+password "two words"', "/password:example", '"-password=secret -flag"'])(
  "discards legacy password parameters (%s)",
  (bad) => {
    const stored = { ...DEFAULT_SETTINGS, extraArgs: "-window " + bad };
    expect(restoreSettings(stored).extraArgs).toBe("-window");
    expect(launchArgs(stored)).toBe("-skipIntro -nosplash -window");
  },
);

it("suggests a larger interface only on large, lightly scaled desktops", () => {
  const uhd = { width: 3840, height: 2160 };
  expect(suggestedScale(uhd, 3840, 2100)).toBe(1.5);
  expect(suggestedScale(uhd, 1440, 860)).toBe(1.25);
  expect(suggestedScale(uhd, 1900, 850)).toBe(1.25);
  expect(suggestedScale({ width: 3072, height: 1728 }, 3072, 1680)).toBe(1.25);
  expect(suggestedScale({ width: 2560, height: 1440 }, 2560, 1400)).toBeNull();
  expect(suggestedScale({ width: 3440, height: 1440 }, 3440, 1400)).toBeNull();
  expect(suggestedScale({ width: 1920, height: 1080 }, 1440, 860)).toBeNull();
});

it("recovers individual broken settings without losing the chosen folder or launch preferences", () => {
  const stored = {
    dayzDir: "D:/DayZ",
    extraArgs: null,
    uiScale: 999,
    language: "unknown",
    afterLaunch: "close",
    windowed: true,
  };
  const settings = restoreSettings(stored as unknown as Settings);
  expect(settings).toEqual({ ...DEFAULT_SETTINGS, dayzDir: "D:/DayZ", afterLaunch: "close", windowed: true });
  expect(launchArgs(settings)).toBe("-skipIntro -nosplash -window");
});

it("preserves valid preferences across a JSON round trip", () => {
  const preferences = fc.record({
    profileName: fc.string(),
    uiScale: fc.integer({ min: 9, max: 15 }).map((n) => n / 10),
    windowed: fc.boolean(),
    showCountryFlags: fc.boolean(),
    showFullCountryNames: fc.boolean(),
    theme: fc.constantFrom("system", "light", "dark"),
    afterLaunch: fc.constantFrom("keep", "minimise", "close"),
  });
  fc.assert(
    fc.property(preferences, (values) => {
      const settings = { ...DEFAULT_SETTINGS, ...values };
      expect(restoreSettings(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
    }),
  );
});
