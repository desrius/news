interface Env {
  DB: D1Database;
  FETCH_QUEUE: Queue;
  SUMMARY_QUEUE: Queue;
  ASSETS: Fetcher;
  AI: Ai;
  GROQ_API_KEY: string;
  RUN_TOKEN: string;
  CONTACT_EMAIL: string;
  PUBLIC_ORIGIN: string;
  AUTH_URL: string;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}
