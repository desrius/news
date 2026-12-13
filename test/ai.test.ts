import { describe, expect, it } from "vitest";
import { validateDigest } from "../src/ai";

describe("digest validation", () => {
  const valid = {
    stories: [{
      titel: "Klarer Titel",
      zusammenfassung: "Kurze Zusammenfassung.",
      warum_wichtig: "Das betrifft viele Leser.",
      wichtigkeit: 4,
      ist_meinung: false,
      quellen: [{ name: "Quelle", url: "https://example.com/story" }]
    }]
  };

  it("accepts schema-compliant model output", () => {
    expect(validateDigest(valid)).toEqual(valid);
  });

  it("rejects importance outside the one-to-five scale", () => {
    expect(() => validateDigest({
      stories: [{ ...valid.stories[0], wichtigkeit: 7 }]
    })).toThrow(/schema/);
  });

  it("rejects executable source URL schemes", () => {
    expect(() => validateDigest({
      stories: [{ ...valid.stories[0], quellen: [{ name: "Quelle", url: "javascript:alert(1)" }] }]
    })).toThrow(/Unsupported source URL/);
  });
});
