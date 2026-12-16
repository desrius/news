import { getDigestResponse, getInsiderResponse, getScoresResponse, json } from "./api";
import { aiRetryDelay, completeRun, fetchSource, finalizeRun, startRun, summarizeCategory, summarizeSupplement } from "./pipeline";
import type { FetchMessage, SummaryMessage } from "./types";
import { AuthenticationError, createAuthVerifier } from "@desrius/auth-server";

const SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self' https://auth.imantas.de http://localhost:8788; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
};

const verifiers = new Map<string, ReturnType<typeof createAuthVerifier>>();

async function requireUser(request: Request, env: Env) {
  const issuer = env.AUTH_URL.replace(/\/+$/, "");
  const verifier = verifiers.get(issuer) ?? createAuthVerifier({ authUrl: issuer });
  verifiers.set(issuer, verifier);
  try {
    return await verifier.request(request);
  } catch (error) {
    if (!(error instanceof AuthenticationError)) throw error;
    return null;
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/api/run") {
      const authorization = request.headers.get("authorization");
      if (!env.RUN_TOKEN || authorization !== `Bearer ${env.RUN_TOKEN}`) return json({ error: "Unauthorized" }, 401);
      const runId = await startRun(env);
      return json({ runId, status: "queued" }, 202);
    }
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
    if (url.pathname.startsWith("/api/") && url.pathname !== "/api/health") {
      if (!await requireUser(request, env)) return json({ error: "Unauthorized" }, 401);
    }
    let response: Response;
    if (url.pathname === "/api/digest/latest") {
      response = await getDigestResponse(env.DB);
    } else if (/^\/api\/digest\/\d{4}-\d{2}-\d{2}$/.test(url.pathname)) {
      response = await getDigestResponse(env.DB, url.pathname.split("/").at(-1), url.searchParams.get("edition") ?? undefined);
    } else if (url.pathname === "/api/scores") {
      response = await getScoresResponse(env.DB, url.searchParams.get("date") ?? undefined, url.searchParams.get("edition") ?? undefined);
    } else if (url.pathname === "/api/insider") {
      response = await getInsiderResponse(env.DB, url.searchParams.get("date") ?? undefined, url.searchParams.get("edition") ?? undefined);
    } else if (url.pathname === "/api/health") {
      response = json({ status: "ok" });
    } else {
      response = await env.ASSETS.fetch(request);
    }
    return withSecurityHeaders(response);
  },

  async scheduled(_controller, env, ctx): Promise<void> {
    ctx.waitUntil(startRun(env));
  },

  async queue(batch, env): Promise<void> {
    for (const message of batch.messages) {
      try {
        const body = message.body as FetchMessage | SummaryMessage;
        if (body.kind === "fetch") await fetchSource(env, body);
        else if (body.kind === "summarize") await summarizeCategory(env, body);
        else if (body.kind === "finalize") await finalizeRun(env, body);
        else if (body.kind === "supplement") await summarizeSupplement(env, body);
        else if (body.kind === "complete") await completeRun(env, body);
      } catch (error) {
        if (batch.queue === "summarize") message.retry({ delaySeconds: aiRetryDelay(error) });
      }
    }
  }
} satisfies ExportedHandler<Env>;

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
