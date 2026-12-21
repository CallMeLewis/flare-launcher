import { expect, it } from "vitest";
import { matchesSetting } from "./settings-group";

it("matches words across category and setting in any order", () => {
  const terms = ["Appearance", "Server list", "Compact view"];
  expect(matchesSetting("  compact  SERVER ", terms)).toBe(true);
  expect(matchesSetting("compact game", terms)).toBe(false);
});

it("matches translated labels without accents and keeps launch flags searchable", () => {
  expect(matchesSetting("ecran", ["Écran"])).toBe(true);
  expect(matchesSetting("-nopause", ["Startup", "-noPause"])).toBe(true);
});
