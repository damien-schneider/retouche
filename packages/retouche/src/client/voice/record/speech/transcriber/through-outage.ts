const RETRY_DELAYS_MS = [500, 1500, 4000];

/**
 * Repeats a request that got no answer. A restarting dev server or a phone between two
 * networks drops requests for a moment, and a clip is the only copy of what was said.
 * `fetch` throws a TypeError then, which a caller may wrap in its own error.
 */
export async function throughOutage<Answer>(
  request: () => Promise<Answer>,
  signal: AbortSignal
): Promise<Answer> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await request();
    } catch (error) {
      const wasUnanswered =
        error instanceof TypeError ||
        (error instanceof Error && error.cause instanceof TypeError);
      if (signal.aborted || !wasUnanswered) {
        throw error;
      }
    }
    const pause = Promise.withResolvers<null>();
    window.setTimeout(pause.resolve, delay, null);
    await pause.promise;
  }
  return await request();
}
