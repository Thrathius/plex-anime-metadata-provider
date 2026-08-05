import fs from 'fs';
import path from 'path';
import { env } from '../config/env';

type Entry = { value: unknown; expiresAt: number };

// A small persistent TTL cache shared by all upstream clients (AniDB, Jikan).
// Purpose: keep this provider a "good citizen" of AniDB/MAL rate limits by
// never re-fetching the same entity within its TTL window, regardless of how
// many concurrent Plex Media Server match/metadata requests come in.
//
// Implementation note: deliberately a flat JSON file rather than a native
// module (e.g. sqlite3) so the project has zero native build dependencies —
// simplifies Docker builds and cross-platform installs. For very large
// libraries (tens of thousands of cached titles), swap this for Redis or
// SQLite; the `Cache` interface below is the only thing that would need to
// change.
class Cache {
  private filePath: string;
  private store: Record<string, Entry> = {};
  private dirty = false;

  constructor(dbPath: string) {
    this.filePath = dbPath.replace(/\.sqlite$/, '.json');
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(this.filePath)) {
      try {
        this.store = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      } catch {
        this.store = {};
      }
    }
    setInterval(() => this.flush(), 5000).unref();
  }

  private flush(): void {
    if (!this.dirty) return;
    fs.writeFileSync(this.filePath, JSON.stringify(this.store));
    this.dirty = false;
  }

  get<T>(key: string): T | undefined {
    const entry = this.store[key];
    if (!entry) return undefined;
    if (entry.expiresAt < Date.now()) {
      delete this.store[key];
      this.dirty = true;
      return undefined;
    }
    return entry.value as T;
  }

  set(key: string, value: unknown, ttlHours: number): void {
    this.store[key] = { value, expiresAt: Date.now() + ttlHours * 3600 * 1000 };
    this.dirty = true;
  }

  async wrap<T>(key: string, ttlHours: number, fn: () => Promise<T>): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== undefined) return cached;
    const value = await fn();
    this.set(key, value, ttlHours);
    return value;
  }
}

export const cache = new Cache(env.cacheDbPath);
