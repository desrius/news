import { afterEach, describe, expect, it, vi } from "vitest";
import { generateDigest, validateDigest, validateDigestSources } from "../src/ai";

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

  it("rejects source URLs not supplied by an input feed", () => {
    const digest = validateDigest(valid);
    expect(() => validateDigestSources(digest, new Set(["https://trusted.example/story"])))
      .toThrow(/was not present in input/);
  });
});

describe("AI provider fallback", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("continues to the smaller model when the primary model is rate limited", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({ stories: [] }) } }] }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await generateDigest({ GROQ_API_KEY: "test" } as Env, "prompt");

    expect(result).toEqual({ digest: { stories: [] }, model: "openai/gpt-oss-20b" });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body)).model).toBe("openai/gpt-oss-20b");
  });
});
