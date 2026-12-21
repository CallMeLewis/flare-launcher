import { describe, expect, it } from "vitest";
import { mapArtwork } from "./map-artwork";

describe("map artwork", () => {
  it("uses the base map for seasonal variants", () => {
    for (const map of ["chernarusplus", "enoch"]) {
      expect(mapArtwork(map, "wide")).toBeDefined();
      expect(mapArtwork(map + "gloom", "wide")).toEqual(mapArtwork(map, "wide"));
    }
  });

  it("leaves the shared landscape in place for unrecognised maps", () => {
    expect(mapArtwork("custom", "detail")).toBeUndefined();
    expect(mapArtwork("", "launch")).toBeUndefined();
  });
});
