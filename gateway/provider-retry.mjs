// When a whole class submits at once, Azure Speech may briefly answer
// "too many requests". Microsoft Support (case 2612120060000015) recommends a
// short exponential backoff with random jitter instead of failing at once.
//
// Only errors that mean "Azure refused before it processed any audio" are
// retried, so a retry never pays for the same recording twice.
export const RETRYABLE_PROVIDER_CODES = Object.freeze([
  "PROVIDER_RATE_LIMITED",
  "PROVIDER_START_FAILED"
]);

export const PROVIDER_RETRY_DELAYS_MS = Object.freeze([1_000, 2_000, 4_000]);

export async function withProviderRetry(run, {
  isRetryable = (error) => RETRYABLE_PROVIDER_CODES.includes(error?.code),
  delaysMs = PROVIDER_RETRY_DELAYS_MS,
  random = Math.random,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  onRetry = () => {}
} = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= delaysMs.length || !isRetryable(error)) throw error;
      const baseMs = delaysMs[attempt];
      // Up to +25% jitter, so 30 iPads do not all retry in the same second.
      const delayMs = Math.round(baseMs + baseMs * 0.25 * random());
      onRetry({ attempt: attempt + 1, delayMs, code: error?.code });
      await wait(delayMs);
    }
  }
}
