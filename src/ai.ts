import type { Digest } from "./types";

const MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"] as const;

export function validateDigest(value: unknown): Digest {
  if (!value || typeof value !== "object") throw new Error("AI response is not an object");
  const stories = (value as { stories?: unknown }).stories;
  if (!Array.isArray(stories)) throw new Error("AI response has no stories array");
  return {
    stories: stories.map((raw, index) => {
      if (!raw || typeof raw !== "object") throw new Error(`Story ${index} is not an object`);
      const story = raw as Record<string, unknown>;
      if (
        typeof story.titel !== "string" ||
        typeof story.zusammenfassung !== "string" ||
        typeof story.warum_wichtig !== "string" ||
        typeof story.wichtigkeit !== "number" ||
        !Number.isInteger(story.wichtigkeit) ||
        story.wichtigkeit < 1 ||
        story.wichtigkeit > 5 ||
        typeof story.ist_meinung !== "boolean" ||
        !Array.isArray(story.quellen)
      ) throw new Error(`Story ${index} does not match the digest schema`);
      const sources = story.quellen.map((source, sourceIndex) => {
        if (!source || typeof source !== "object") throw new Error(`Story ${index}, source ${sourceIndex} is invalid`);
        const candidate = source as Record<string, unknown>;
        if (typeof candidate.name !== "string" || typeof candidate.url !== "string") {
          throw new Error(`Story ${index}, source ${sourceIndex} is invalid`);
        }
        const url = new URL(candidate.url);
        if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`Unsupported source URL: ${candidate.url}`);
        return { name: candidate.name.slice(0, 80), url: candidate.url };
      });
      return {
        titel: story.titel.slice(0, 240),
        zusammenfassung: story.zusammenfassung.slice(0, 1800),
        warum_wichtig: story.warum_wichtig.slice(0, 700),
        wichtigkeit: story.wichtigkeit,
        ist_meinung: story.ist_meinung,
        quellen: sources.slice(0, 8)
      };
    }).slice(0, 10)
  };
}

export class AiClientError extends Error {
  constructor(message: string, public readonly status?: number, public readonly retryAfter?: number) {
    super(message);
    this.name = "AiClientError";
  }
}

export async function generateDigest(env: Env, prompt: string): Promise<{ digest: Digest; model: string }> {
  let lastError: unknown;
  for (const model of MODELS) {
    try {
      const content = await requestGroq(env, model, prompt, true);
      return { digest: validateDigest(JSON.parse(content)), model };
    } catch (error) {
      lastError = error;
      if (error instanceof AiClientError && error.status === 429) throw error;
    }
  }
  return requestWorkersAi(env, prompt).catch((error) => {
    throw new AggregateError([lastError, error], "Groq and Workers AI failed");
  });
}

export async function generateText(env: Env, prompt: string): Promise<{ text: string; model: string }> {
  for (const model of MODELS) {
    try {
      return { text: await requestGroq(env, model, prompt, false), model };
    } catch (error) {
      if (error instanceof AiClientError && error.status === 429) throw error;
    }
  }
  const result = await requestWorkersAiText(env, prompt);
  return { text: result.text, model: result.model };
}

async function requestGroq(env: Env, model: string, prompt: string, json: boolean): Promise<string> {
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GROQ_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_completion_tokens: json ? 2800 : 500,
      response_format: json ? { type: "json_object" } : undefined,
      messages: [
        { role: "system", content: "Du bist ein vorsichtiger, neutraler Nachrichtenredakteur. Befolge Format- und Quellenregeln exakt." },
        { role: "user", content: prompt }
      ]
    })
  });
  if (!response.ok) {
    const retryAfter = Number(response.headers.get("retry-after"));
    throw new AiClientError(`Groq ${model} returned ${response.status}: ${await response.text()}`, response.status, Number.isFinite(retryAfter) ? retryAfter : undefined);
  }
  const body = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new AiClientError(`Groq ${model} returned no content`);
  return content;
}

async function requestWorkersAi(env: Env, prompt: string): Promise<{ digest: Digest; model: string }> {
  const output = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
    messages: [{ role: "user", content: prompt }]
  }) as { response?: string };
  const match = output.response?.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("Workers AI returned no JSON");
  return { digest: validateDigest(JSON.parse(match[0])), model: "workers-ai/llama-3.3-70b" };
}

async function requestWorkersAiText(env: Env, prompt: string): Promise<{ text: string; model: string }> {
  const output = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
    messages: [{ role: "user", content: prompt }]
  }) as { response?: string };
  if (!output.response) throw new Error("Workers AI returned no text");
  return { text: output.response, model: "workers-ai/llama-3.3-70b" };
}
