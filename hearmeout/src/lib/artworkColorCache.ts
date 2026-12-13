type Result = { color: string | null; retryAt: number };

export function createArtworkColorCache(
  load: (url: string) => Promise<string | null>,
  { limit = 4, capacity = 800, retryMs = 60_000, now = Date.now } = {},
) {
  const values = new Map<string, Result>();
  const pending = new Map<string, Promise<string | null>>();
  const queue: (() => void)[] = [];
  let active = 0;

  function drain() {
    while (active < limit && queue.length) queue.shift()?.();
  }

  return (url: string): Promise<string | null> => {
    const running = pending.get(url);
    if (running) return running;
    const cached = values.get(url);
    if (cached) {
      values.delete(url);
      if (cached.retryAt > now()) {
        values.set(url, cached);
        return Promise.resolve(cached.color);
      }
    }

    const queued = new Promise<string | null>(resolve => {
      queue.push(() => {
        active++;
        void Promise.resolve().then(() => load(url)).catch(() => null).then(color => {
          pending.delete(url);
          values.set(url, { color, retryAt: color ? Infinity : now() + retryMs });
          while (values.size > capacity) values.delete(values.keys().next().value!);
          active--;
          resolve(color);
          drain();
        });
      });
    });
    pending.set(url, queued);
    drain();
    return queued;
  };
}
