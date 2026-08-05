import PQueue from 'p-queue';

// A single-concurrency queue with an enforced minimum interval between task
// starts. Used to keep every AniDB / Jikan client well inside published rate
// limits regardless of how many concurrent Plex requests arrive.
export function createRateLimitedQueue(minIntervalMs: number): PQueue {
  return new PQueue({ concurrency: 1, interval: minIntervalMs, intervalCap: 1 });
}
