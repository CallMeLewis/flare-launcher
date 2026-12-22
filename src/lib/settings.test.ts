import * as fc from "fast-check";
import { expect, it } from "vitest";
import { launchArgs } from "./launch-options";
import { DEFAULT_SETTINGS, restoreSettings } from "./settings";
import type { Settings } from "./types";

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
