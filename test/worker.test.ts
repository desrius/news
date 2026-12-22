import { expect, it, vi } from "vitest";
import worker from "../src/worker";

it("retries unexpected fetch queue errors instead of acknowledging the message", async () => {
  const retry = vi.fn();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const batch = {
      queue: "fetch",
      messages: [{ body: { kind: "fetch", runId: "run", sourceId: "missing" }, retry }]
    } as unknown as MessageBatch;
    await worker.queue(batch, {} as Env);
    expect(retry).toHaveBeenCalledWith({ delaySeconds: 60 });
    expect(log).toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});
