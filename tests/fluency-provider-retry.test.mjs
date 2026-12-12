import assert from "node:assert/strict";
import test from "node:test";

import { withProviderRetry, PROVIDER_RETRY_DELAYS_MS } from "../gateway/provider-retry.mjs";
import { AssessmentProviderError } from "../gateway/azure-pronunciation-assessor.mjs";

const rateLimited = () => new AssessmentProviderError("PROVIDER_RATE_LIMITED", "Assessment service unavailable.");

test("a rate-limited assessment is retried with growing, jittered waits", async () => {
  const waits = [];
  let calls = 0;
  const result = await withProviderRetry(async () => {
    calls += 1;
    if (calls < 3) throw rateLimited();
    return "scored";
  }, { wait: async (ms) => { waits.push(ms); }, random: () => 1 });
  assert.equal(result, "scored");
  assert.equal(calls, 3);
  assert.deepEqual(waits, [1_250, 2_500]);
});

test("retries stop after three waits and the last error is kept", async () => {
  let calls = 0;
  await assert.rejects(
    withProviderRetry(async () => { calls += 1; throw rateLimited(); }, { wait: async () => {}, random: () => 0 }),
    (error) => error.code === "PROVIDER_RATE_LIMITED"
  );
  assert.equal(calls, PROVIDER_RETRY_DELAYS_MS.length + 1);
});

test("errors that may already have been billed or cannot improve are not retried", async () => {
  for (const code of ["SPEECH_NOT_RECOGNIZED", "SPEECH_TOO_BRIEF", "PROVIDER_TIMEOUT", "PROVIDER_CONNECTION_FAILED", "PROVIDER_AUTH_FAILED"]) {
    let calls = 0;
    await assert.rejects(
      withProviderRetry(async () => { calls += 1; throw new AssessmentProviderError(code, "x"); }, { wait: async () => { throw new Error("must not wait"); } }),
      (error) => error.code === code
    );
    assert.equal(calls, 1, code);
  }
});
